//! Skill kurma, güncelleme, kapatma, açma, kaldırma ve zip hazırlama.
//!
//! Güvenlik kuralları:
//! - Yalnızca `kok/<id>` ve `veri/...` altına yazılır. Diske her dokunuştan önce yol
//!   `gercek_alt_yol(kok|veri, ..)` ile çözülür ve işlem dönen gerçek yol üzerinde yapılır
//!   (kök altındaki bir bağlantı dışarıyı gösteriyorsa `IzinsizYol`).
//! - İndirilen dosyalar `veri/gecici/<id>-<zaman>/` içine `create_new` ile yazılır, var olan
//!   bir dosyanın içine asla yazılmaz; sonra tek `rename` ile `kok/<id>` yapılır.
//! - `kok/<id>` kendisi bir bağlantıysa (sembolik bağlantı/junction) yalnızca bağlantı
//!   taşınır ya da silinir, içine girilmez. Farklı sürücüye kopyala-sil yedeği bağlantı
//!   içeren ağaçları reddeder.
//! - SkillLB'nin kurmadığı bir öğe (kayıtta etkin olmayan klasör ya da dosya) hiçbir zaman
//!   kalıcı silinmez: kaldırılınca ya da onayla üzerine kurulunca `veri/yedek/<hedef>/` içine taşınır.
//! - Bütün kayıt değiştiren işlemler tek bir süreç içi kilitle sırayla çalışır (kayıt kaybolmasın).
//! - Yarıda kalan işlemlerin artıkları yalnız SkillLB'nin adlandırma desenine uyar ve
//!   `artiklari_temizle` ile silinir. Kök altında bunlar `kok/.skilllb-gecici/` içinde durur,
//!   böylece skill klasörü düzeyinde (`kok/<ad>/SKILL.md`) hiçbir artık görünmez.

use crate::araclar::Hedef;
use crate::hata::Hata;
use crate::indirici::{Indirici, ham_url};
use crate::kayit::{KayitDeposu, KayitDurumu, KurulumKaydi, simdi_rfc3339};
use crate::yol::{gercek_alt_yol, goreli_yol_dogrula, icinde_mi, repo_dogrula, sha_dogrula, skill_id_dogrula};
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::fs::{self, OpenOptions};
use std::io::{self, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Mutex, MutexGuard};
use std::time::{SystemTime, UNIX_EPOCH};

/// Bir skill'de en çok bu kadar dosya olabilir.
pub const EN_COK_DOSYA: usize = 2000;
/// Bir skill'in toplam boyutu (dosya başına sınır `indirici::EN_BUYUK_DOSYA`).
pub const EN_BUYUK_TOPLAM: u64 = 200 * 1024 * 1024;
/// Kök ya da veri klasörlerinde aynı sürücüde kenara alınan öğelerin durduğu gizli alt klasör.
const YAN_KLASOR: &str = ".skilllb-gecici";
/// `artiklari_temizle` bundan yeni artıklara dokunmaz (başka bir SkillLB penceresinde süren iş olabilir).
const ARTIK_YASI_NS: u128 = 60 * 60 * 1_000_000_000;
/// `gecici_desen`in tanıdığı etiketler.
const ETIKETLER: [&str; 4] = ["eski", "silinen", "kopya", "silinecek"];

/// Kayıt dosyasını okuyup yazan işlemler (Tauri komutları paralel çalışır) aynı anda
/// çalışırsa biri ötekinin kaydını ezer; kaydı kaybolan skill "elle eklenmiş" görünür.
static ISLEM_KILIDI: Mutex<()> = Mutex::new(());

fn kilit() -> MutexGuard<'static, ()> {
    // Bir işlem panik yapsa da kilit kullanılabilir kalsın (korunan veri yok).
    ISLEM_KILIDI.lock().unwrap_or_else(|e| e.into_inner())
}

/// İndirilen toplam boyutu `sinir` ile sınırlar.
fn toplama_ekle(toplam: &mut u64, n: usize, sinir: u64) -> Result<(), Hata> {
    *toplam = toplam.saturating_add(n as u64);
    if *toplam > sinir {
        Err(gecersiz(format!("skill dosyaları toplamda {} MB sınırını aşıyor", sinir.div_ceil(1024 * 1024))))
    } else {
        Ok(())
    }
}

/// `<ad>-<ns>-<süreç>-<sayaç>[-<etiket>]` (bkz. `benzersiz`) → oluşturulma zamanı (ns).
/// `ad` yalnızca `[a-z0-9-]`; desene uymayan her ad `None` (kullanıcının öğesi sayılır).
fn gecici_desen(ad: &str) -> Option<u128> {
    let govde = ETIKETLER
        .iter()
        .find_map(|e| ad.strip_suffix(e).and_then(|g| g.strip_suffix('-')))
        .unwrap_or(ad);
    let mut p = govde.rsplitn(4, '-');
    let (sayac, surec, ns, on) = (p.next()?, p.next()?, p.next()?, p.next()?);
    let rakam = |s: &str| !s.is_empty() && s.bytes().all(|c| c.is_ascii_digit());
    let on_iyi = on.bytes().next().is_some_and(|c| c.is_ascii_lowercase() || c.is_ascii_digit())
        && on.bytes().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == b'-');
    if rakam(sayac) && rakam(surec) && rakam(ns) && on_iyi { ns.parse().ok() } else { None }
}

/// `veri/zip` içindeki yarım zip: `.<id>-<benzersiz>.zip.tmp`.
fn zip_desen(ad: &str) -> Option<u128> {
    gecici_desen(ad.strip_prefix('.')?.strip_suffix(".zip.tmp")?)
}

fn simdi_ns() -> u128 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_nanos()).unwrap_or(0)
}

#[derive(Deserialize, Clone, Debug)]
pub struct KurIstegi {
    pub skill_id: String,
    pub repo: String,
    pub sha: String,
    pub yol: String,
    pub dosyalar: Vec<String>,
    pub uzerine_yaz: bool,
}

pub struct Kurucu<'a> {
    /// Hedef skill klasörü (ör. `~/.claude/skills`).
    pub kok: PathBuf,
    /// Uygulama veri klasörü (`app_data_dir`).
    pub veri: PathBuf,
    pub hedef: Hedef,
    pub indirici: &'a dyn Indirici,
    pub depo: &'a KayitDeposu,
}

#[derive(Serialize, Debug, PartialEq)]
pub struct ElleEklenmis {
    pub ad: String,
    pub yol: PathBuf,
}

fn gecersiz(m: impl Into<String>) -> Hata {
    Hata::Gecersiz(m.into())
}

/// Kapalı skill'lerin durduğu alt klasör adı: `veri/kapali/<bu>/<id>`.
fn hedef_klasoru(h: Hedef) -> &'static str {
    match h {
        Hedef::Claude => "claude",
        Hedef::ClaudeSohbet => "claude-sohbet",
        Hedef::Antigravity => "antigravity",
    }
}

/// Dosya sisteminin (NTFS) büyük/küçük harf duyarsız eşlemesini kapsayan, ondan daha geniş
/// bir anahtar. Fazladan eşleme güvenli yöndür (istek reddedilir).
fn harf_anahtari(s: &str) -> String {
    s.to_uppercase().to_lowercase()
}

/// İsteği diske dokunmadan doğrular.
fn istek_dogrula(i: &KurIstegi) -> Result<(), Hata> {
    skill_id_dogrula(&i.skill_id)?;
    repo_dogrula(&i.repo)?;
    sha_dogrula(&i.sha)?;
    goreli_yol_dogrula(&i.yol)?;
    if i.dosyalar.is_empty() {
        return Err(gecersiz("dosya listesi boş"));
    }
    if i.dosyalar.len() > EN_COK_DOSYA {
        return Err(gecersiz(format!("en çok {EN_COK_DOSYA} dosya kurulabilir")));
    }
    for d in &i.dosyalar {
        goreli_yol_dogrula(d)?;
    }
    if !i.dosyalar.iter().any(|d| d == "SKILL.md") {
        return Err(gecersiz("skill klasöründe SKILL.md yok"));
    }
    // Aynı yere düşen adlar: `SKILL.md`/`skill.md`, ya da hem dosya hem klasör olan `a` ve `a/b`.
    let anahtarlar: Vec<String> = i.dosyalar.iter().map(|d| harf_anahtari(d)).collect();
    let mut kume = HashSet::with_capacity(anahtarlar.len());
    for (a, d) in anahtarlar.iter().zip(&i.dosyalar) {
        if !kume.insert(a.as_str()) {
            return Err(gecersiz(format!("aynı adı taşıyan iki dosya var ({d:?})")));
        }
    }
    for (a, d) in anahtarlar.iter().zip(&i.dosyalar) {
        for (n, _) in a.match_indices('/') {
            if kume.contains(&a[..n]) {
                return Err(gecersiz(format!("{d:?} bir dosyanın altında olamaz")));
            }
        }
    }
    Ok(())
}

/// `taban` + `/` ayraçlı göreli yol.
fn birlestir(taban: &Path, goreli: &str) -> PathBuf {
    let mut p = taban.to_path_buf();
    for parca in goreli.split('/') {
        p.push(parca);
    }
    p
}

/// Geçici adlar için benzersiz ek: `<nanosaniye>-<süreç>-<sayaç>`.
fn benzersiz() -> String {
    static SAYAC: AtomicU64 = AtomicU64::new(0);
    format!("{}-{}-{}", simdi_ns(), std::process::id(), SAYAC.fetch_add(1, Ordering::Relaxed))
}

/// `kok` altındaki `yol` klasörünü (ara klasörlerle) oluşturur ve gerçek yolunu döndürür.
/// Oluşturmadan önce ve sonra `gercek_alt_yol` denetimi yapılır.
fn klasor_hazirla(kok: &Path, yol: &Path) -> Result<PathBuf, Hata> {
    fs::create_dir_all(kok)?;
    let g = gercek_alt_yol(kok, yol)?;
    fs::create_dir_all(&g)?;
    gercek_alt_yol(kok, yol)
}

/// Var olan bir dosyanın (ya da sabit/sembolik bağlantının) içine asla yazmaz.
fn yeni_dosya_yaz(yol: &Path, icerik: &[u8]) -> Result<(), Hata> {
    let mut f = OpenOptions::new().write(true).create_new(true).open(yol)?;
    f.write_all(icerik)?;
    f.sync_all()?;
    Ok(())
}

#[derive(Clone, Copy, PartialEq, Debug)]
enum Tur {
    Yok,
    Klasor,
    Dosya,
    Baglanti,
}

/// `kok/<ad>` öğesinin gerçek yolu ve türü. `ad` tek bir doğrulanmış bileşendir.
/// Öğenin kendisi bir bağlantıysa `Baglanti` döner (içine girilmez); kök altındaki
/// başka bir bağlantı ya da kök dışı bir yol `IzinsizYol` olur. Kök yoksa `Yok`.
fn oge(kok: &Path, ad: &str) -> Result<(PathBuf, Tur), Hata> {
    let lex = kok.join(ad);
    match fs::symlink_metadata(kok) {
        Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok((lex, Tur::Yok)),
        Err(e) => return Err(e.into()),
        Ok(_) => {}
    }
    match gercek_alt_yol(kok, &lex) {
        Ok(g) => {
            let tur = match fs::symlink_metadata(&g) {
                Err(e) if e.kind() == io::ErrorKind::NotFound => Tur::Yok,
                Err(e) => return Err(e.into()),
                Ok(m) if m.file_type().is_symlink() => return Err(Hata::IzinsizYol(lex.display().to_string())),
                Ok(m) if m.is_dir() => Tur::Klasor,
                Ok(_) => Tur::Dosya,
            };
            Ok((g, tur))
        }
        Err(Hata::IzinsizYol(m)) => {
            // Tek izinli durum: son bileşenin kendisi bir bağlantı.
            let gk = fs::canonicalize(kok)?;
            let g = gk.join(ad);
            let baglanti = fs::symlink_metadata(&g).map(|m| m.file_type().is_symlink()).unwrap_or(false);
            if icinde_mi(&gk, &g) && g.parent() == Some(gk.as_path()) && baglanti {
                Ok((g, Tur::Baglanti))
            } else {
                Err(Hata::IzinsizYol(m))
            }
        }
        Err(e) => Err(e),
    }
}

/// Öğeyi siler. Bağlantıysa yalnız bağlantıyı kaldırır; klasörü silerken içindeki
/// bağlantıları izlemez (`remove_dir_all` bağlantının hedefine girmez).
fn sil_oge(p: &Path) -> io::Result<()> {
    match fs::symlink_metadata(p) {
        Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(()),
        Err(e) => Err(e),
        Ok(m) if m.file_type().is_symlink() => baglanti_kaldir(p, &m),
        Ok(m) if m.is_dir() => fs::remove_dir_all(p),
        Ok(_) => fs::remove_file(p),
    }
}

#[cfg(windows)]
fn baglanti_kaldir(p: &Path, m: &fs::Metadata) -> io::Result<()> {
    use std::os::windows::fs::MetadataExt;
    const FILE_ATTRIBUTE_DIRECTORY: u32 = 0x10;
    // Junction ve klasör bağlantısı `RemoveDirectory` ile, dosya bağlantısı `DeleteFile` ile
    // kaldırılır; ikisi de bağlantının hedefine dokunmaz.
    if m.file_attributes() & FILE_ATTRIBUTE_DIRECTORY != 0 { fs::remove_dir(p) } else { fs::remove_file(p) }
}

#[cfg(not(windows))]
fn baglanti_kaldir(p: &Path, _m: &fs::Metadata) -> io::Result<()> {
    fs::remove_file(p)
}

fn var_mi(p: &Path) -> io::Result<bool> {
    match fs::symlink_metadata(p) {
        Ok(_) => Ok(true),
        Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(false),
        Err(e) => Err(e),
    }
}

/// Ağaçta (kökü dahil) hiç bağlantı yoksa `Ok`.
fn baglantisiz_mi(p: &Path) -> Result<(), Hata> {
    let m = fs::symlink_metadata(p)?;
    if m.file_type().is_symlink() {
        return Err(Hata::IzinsizYol(format!(
            "{} bir bağlantı; başka bir sürücüye kopyalanamaz. Bağlantıyı kaldırıp tekrar dene",
            p.display()
        )));
    }
    if m.is_dir() {
        for e in fs::read_dir(p)? {
            baglantisiz_mi(&e?.path())?;
        }
    }
    Ok(())
}

/// Bağlantı izlemeden kopyalar; dosyalar `create_new` ile oluşturulur.
fn agac_kopyala(kaynak: &Path, hedef: &Path) -> Result<(), Hata> {
    let m = fs::symlink_metadata(kaynak)?;
    if m.file_type().is_symlink() {
        return Err(Hata::IzinsizYol(kaynak.display().to_string()));
    }
    if m.is_dir() {
        fs::create_dir(hedef)?;
        for e in fs::read_dir(kaynak)? {
            let e = e?;
            agac_kopyala(&e.path(), &hedef.join(e.file_name()))?;
        }
    } else {
        let mut k = fs::File::open(kaynak)?;
        let mut h = OpenOptions::new().write(true).create_new(true).open(hedef)?;
        io::copy(&mut k, &mut h)?;
        h.sync_all()?;
    }
    Ok(())
}

/// `p` ile aynı klasörde (dolayısıyla aynı sürücüde) ama skill olarak görünmeyecek bir ad:
/// `<üst>/.skilllb-gecici/<ad>-<benzersiz>-<etiket>`. Yan klasör yoksa oluşturulur; bir
/// bağlantıysa (dışarıyı gösterebilir) reddedilir. `p` gerçek (bağlantısız) bir yol olmalıdır.
fn yan_yol(p: &Path, etiket: &str) -> Result<PathBuf, Hata> {
    let izinsiz = || Hata::IzinsizYol(p.display().to_string());
    let ust = p.parent().ok_or_else(izinsiz)?;
    let ad = p.file_name().ok_or_else(izinsiz)?.to_string_lossy().into_owned();
    let klasor = ust.join(YAN_KLASOR);
    match fs::create_dir(&klasor) {
        Ok(()) => {}
        Err(e) if e.kind() == io::ErrorKind::AlreadyExists => {}
        Err(e) => return Err(e.into()),
    }
    let m = fs::symlink_metadata(&klasor)?;
    if m.file_type().is_symlink() || !m.is_dir() {
        return Err(Hata::IzinsizYol(klasor.display().to_string()));
    }
    Ok(klasor.join(format!("{ad}-{}-{etiket}", benzersiz())))
}

/// `yol` bir yan klasördeyse ve yan klasör boşaldıysa yan klasörü kaldırır.
fn yan_klasoru_topla(yol: &Path) {
    if let Some(ust) = yol.parent().filter(|u| u.file_name() == Some(YAN_KLASOR.as_ref())) {
        let bagli = fs::symlink_metadata(ust).map(|m| m.file_type().is_symlink()).unwrap_or(true);
        if !bagli {
            let _ = fs::remove_dir(ust); // boş değilse olmaz; bu istenen davranış
        }
    }
}

/// Kenara alınmış bir öğeyi siler (başarısızsa artık olarak kalır, `artiklari_temizle` toplar).
fn copu_sil(p: &Path) {
    let _ = sil_oge(p);
    yan_klasoru_topla(p);
}

/// Farklı sürücüye taşıma: önce hedefin yanına (gizli yan klasöre) kopyalanır, tek `rename`
/// ile yerine konur, sonra kaynak (kendi yan klasörüne alınıp) silinir. Kaynak kenara
/// alınamazsa (ör. dosya kilitli) kopya silinir ve hiçbir şey değişmez. Bağlantı içeren
/// ağaçlar reddedilir.
fn kopyala_tasi(kaynak: &Path, hedef: &Path) -> Result<(), Hata> {
    if var_mi(hedef)? {
        return Err(Hata::HedefDolu(hedef.display().to_string()));
    }
    baglantisiz_mi(kaynak)?;
    let kopya = yan_yol(hedef, "kopya")?;
    let yerlesti = agac_kopyala(kaynak, &kopya).and_then(|()| Ok(fs::rename(&kopya, hedef)?));
    if let Err(e) = yerlesti {
        copu_sil(&kopya);
        return Err(e);
    }
    yan_klasoru_topla(&kopya);
    let kenar = yan_yol(kaynak, "silinecek").and_then(|cop| {
        fs::rename(kaynak, &cop).map_err(|e| {
            yan_klasoru_topla(&cop);
            Hata::from(e)
        })?;
        Ok(cop)
    });
    match kenar {
        Ok(cop) => {
            copu_sil(&cop);
            Ok(())
        }
        Err(e) => {
            let _ = sil_oge(hedef);
            Err(e)
        }
    }
}

/// `kaynak` → `hedef` (hedef yok olmalı). Aynı sürücüde tek `rename` (bağlantı da bağlantı
/// olarak taşınır); farklı sürücüde `kopyala_tasi`.
fn tasi(kaynak: &Path, hedef: &Path) -> Result<(), Hata> {
    if var_mi(hedef)? {
        return Err(Hata::HedefDolu(hedef.display().to_string()));
    }
    match fs::rename(kaynak, hedef) {
        Ok(()) => Ok(()),
        Err(e) if e.kind() == io::ErrorKind::CrossesDevices => kopyala_tasi(kaynak, hedef),
        Err(e) => Err(e.into()),
    }
}

impl Kurucu<'_> {
    fn sohbet_degil(&self) -> Result<(), Hata> {
        if self.hedef == Hedef::ClaudeSohbet {
            Err(gecersiz("Claude Desktop sohbet tarafına doğrudan kurulamaz. Rehberli kurulumu kullan"))
        } else {
            Ok(())
        }
    }

    /// `veri/gecici` (yoksa oluşturulur); sözcüksel yolu döner, gerçek yol denetimi yapılmıştır.
    fn gecici_klasoru(&self) -> Result<PathBuf, Hata> {
        let lex = self.veri.join("gecici");
        klasor_hazirla(&self.veri, &lex)?;
        Ok(lex)
    }

    /// `veri/gecici/<ad>` için gerçek yol (oluşturulmaz).
    fn gecici_yol(&self, ad: &str) -> Result<PathBuf, Hata> {
        let lex = self.gecici_klasoru()?;
        gercek_alt_yol(&self.veri, &lex.join(ad))
    }

    /// `veri/kapali/<hedef>` klasörünün gerçek yolu (yoksa oluşturulur).
    fn kapali_klasoru(&self) -> Result<PathBuf, Hata> {
        klasor_hazirla(&self.veri, &self.veri.join("kapali").join(hedef_klasoru(self.hedef)))
    }

    /// `veri/kapali/<hedef>` varsa gerçek yolu; yoksa `None` (oluşturulmaz).
    fn kapali_varsa(&self) -> Result<Option<PathBuf>, Hata> {
        let lex = self.veri.join("kapali").join(hedef_klasoru(self.hedef));
        if var_mi(&lex)? { Ok(Some(gercek_alt_yol(&self.veri, &lex)?)) } else { Ok(None) }
    }

    /// Dosyaları `veri/gecici/<id>-<zaman>/` içine indirir. Hata olursa klasör silinir.
    fn indir_gecici(&self, i: &KurIstegi) -> Result<PathBuf, Hata> {
        let lex = self.gecici_klasoru()?.join(format!("{}-{}", i.skill_id, benzersiz()));
        let klasor = gercek_alt_yol(&self.veri, &lex)?;
        fs::create_dir(&klasor)?;
        let sonuc = (|| -> Result<(), Hata> {
            let mut toplam = 0;
            for d in &i.dosyalar {
                let url = ham_url(&i.repo, &i.sha, &i.yol, d)?;
                let icerik = self.indirici.indir(&url)?;
                toplama_ekle(&mut toplam, icerik.len(), EN_BUYUK_TOPLAM)?;
                let hedef = gercek_alt_yol(&self.veri, &birlestir(&lex, d))?;
                if let Some(ust) = hedef.parent() {
                    fs::create_dir_all(ust)?;
                }
                yeni_dosya_yaz(&hedef, &icerik)?;
            }
            Ok(())
        })();
        match sonuc {
            Ok(()) => Ok(klasor),
            Err(e) => {
                let _ = sil_oge(&klasor);
                Err(e)
            }
        }
    }

    /// Uygulamanın kurmadığı öğelerin taşındığı klasör: `veri/yedek/<hedef>`. Arayüz
    /// "Yedekleri göster" için kullanabilir. Bu klasördeki hiçbir şey otomatik silinmez.
    pub fn yedek_klasoru(&self) -> PathBuf {
        yedek_ana_klasoru(&self.veri).join(hedef_klasoru(self.hedef))
    }

    /// Var olan bir öğeyi (klasör, dosya ya da bağlantı) kopyalamadan kenara alır: önce
    /// `veri/gecici/` içine; veri başka sürücüdeyse öğenin yanındaki gizli yan klasöre.
    /// Tek `rename` olduğu için ya tamamen olur ya hiç olmaz (kilitli dosya → `IzinReddi`).
    /// Yalnız SkillLB'nin kendi öğeleri için: kenara alınan öğe sonradan silinir.
    fn kenara_al(&self, yol: &Path, etiket: &str) -> Result<PathBuf, Hata> {
        let ad = yol.file_name().map(|a| a.to_string_lossy().into_owned()).unwrap_or_default();
        let gecici = self.gecici_yol(&format!("{ad}-{}-{etiket}", benzersiz()))?;
        match fs::rename(yol, &gecici) {
            Ok(()) => Ok(gecici),
            Err(e) if e.kind() == io::ErrorKind::CrossesDevices => {
                let yan = yan_yol(yol, etiket)?;
                if let Err(e) = fs::rename(yol, &yan) {
                    yan_klasoru_topla(&yan);
                    return Err(e.into());
                }
                Ok(yan)
            }
            Err(e) => Err(e.into()),
        }
    }

    /// Kullanıcının öğesini `veri/yedek/<hedef>/<ad>-<YYYYAAGG-SSDDss>[-n]` konumuna taşır.
    /// Ya tamamen olur ya hiç olmaz; var olan bir yedeğin üzerine yazmaz.
    fn yedekle(&self, yol: &Path) -> Result<PathBuf, Hata> {
        let lex = self.yedek_klasoru();
        klasor_hazirla(&self.veri, &lex)?;
        let ad = yol.file_name().map(|a| a.to_string_lossy().into_owned()).unwrap_or_default();
        let zaman: String = simdi_rfc3339()
            .chars()
            .filter_map(|c| match c {
                '0'..='9' => Some(c),
                'T' => Some('-'),
                _ => None,
            })
            .collect();
        for n in 0..1000 {
            let aday = if n == 0 { format!("{ad}-{zaman}") } else { format!("{ad}-{zaman}-{n}") };
            let hedef = gercek_alt_yol(&self.veri, &lex.join(aday))?;
            if !var_mi(&hedef)? {
                tasi(yol, &hedef)?;
                return Ok(hedef);
            }
        }
        Err(Hata::Io(format!("{} için yedek adı bulunamadı", yol.display())))
    }

    /// Kur ve güncelle. Sıra: doğrula → kayıt yükle → hedef denetimi → geçiciye indir →
    /// eskiyi kenara al (bizim değilse yedeğe) → geçiciyi `kok/<id>` yap (olmazsa eskiyi
    /// geri koy) → bizim eskiyi sil → kaydet.
    pub fn kur(&self, i: &KurIstegi) -> Result<KurulumKaydi, Hata> {
        istek_dogrula(i)?;
        self.sohbet_degil()?;
        let id = i.skill_id.as_str();
        // Ön denetim: yabancı bir klasör varsa hiçbir şey indirmeden reddet.
        {
            let _k = kilit();
            let kayitlar = self.depo.yukle()?;
            let (_, tur) = oge(&self.kok, id)?;
            if !Self::uzerine_yazilabilir(&kayitlar, self.hedef, id, tur, i.uzerine_yaz) {
                return Err(Hata::HedefDolu(id.into()));
            }
        }
        // İndirme kilit dışında yapılır (uzun sürebilir); yerleştirme ve kayıt kilit altında.
        let gecici = self.indir_gecici(i)?;
        let _k = kilit();
        let sonuc = self.yerlestir_ve_kaydet(&gecici, i);
        if sonuc.is_err() {
            copu_sil(&gecici);
        }
        sonuc
    }

    /// `kok/<id>` (türü `tur`) onaysız değiştirilebilir mi? Yalnızca kendi kurduğumuz (bu hedef
    /// için kayıtlı ve etkin) bir klasör; başka her şey için `uzerine_yaz` (arayüz onayı) gerekir.
    fn uzerine_yazilabilir(kayitlar: &[KurulumKaydi], hedef: Hedef, id: &str, tur: Tur, uzerine_yaz: bool) -> bool {
        tur == Tur::Yok || uzerine_yaz || (tur == Tur::Klasor && Self::bizim_mi(kayitlar, hedef, id))
    }

    /// Bu hedefte `id` için etkin bir kayıt var mı (yani `kok/<id>` SkillLB'nin mi)?
    fn bizim_mi(kayitlar: &[KurulumKaydi], hedef: Hedef, id: &str) -> bool {
        kayitlar.iter().any(|k| k.skill_id == id && k.hedef == hedef && k.durum == KayitDurumu::Etkin)
    }

    /// Kilit altında çağrılır. İndirme sürerken durum değişmiş olabilir: kayıt ve klasör yeniden okunur.
    fn yerlestir_ve_kaydet(&self, gecici: &Path, i: &KurIstegi) -> Result<KurulumKaydi, Hata> {
        let id = i.skill_id.as_str();
        let mut kayitlar = self.depo.yukle()?;
        fs::create_dir_all(&self.kok)?;
        let (hedef, tur) = oge(&self.kok, id)?;
        if !Self::uzerine_yazilabilir(&kayitlar, self.hedef, id, tur, i.uzerine_yaz) {
            return Err(Hata::HedefDolu(id.into()));
        }
        enum Eski {
            /// SkillLB'nin kendi öğesi ya da bir bağlantı: başarıda silinir.
            Sil(PathBuf),
            /// Kullanıcının öğesi: yedekte kalır.
            Yedek(PathBuf),
        }
        let eski = match tur {
            Tur::Yok => None,
            Tur::Baglanti => Some(Eski::Sil(self.kenara_al(&hedef, "eski")?)),
            Tur::Klasor if Self::bizim_mi(&kayitlar, self.hedef, id) => Some(Eski::Sil(self.kenara_al(&hedef, "eski")?)),
            Tur::Klasor | Tur::Dosya => Some(Eski::Yedek(self.yedekle(&hedef)?)),
        };
        if let Err(e) = tasi(gecici, &hedef) {
            let geri = match &eski {
                None => return Err(e),
                Some(Eski::Sil(p)) => (p, fs::rename(p, &hedef).map_err(Hata::from)),
                Some(Eski::Yedek(p)) => (p, tasi(p, &hedef)),
            };
            match geri {
                (p, Err(_)) => {
                    return Err(Hata::Io(format!(
                        "yeni sürüm yerleştirilemedi ({e}) ve eski klasör geri konamadı; eski klasör şurada duruyor: {}",
                        p.display()
                    )));
                }
                (p, Ok(())) => yan_klasoru_topla(p),
            }
            return Err(e);
        }
        if let Some(Eski::Sil(p)) = &eski {
            copu_sil(p);
        }

        let kayit = KurulumKaydi {
            skill_id: id.into(),
            hedef: self.hedef,
            sha: i.sha.clone(),
            kurulma: simdi_rfc3339(),
            durum: KayitDurumu::Etkin,
        };
        match kayitlar.iter().position(|k| k.skill_id == id && k.hedef == self.hedef) {
            Some(n) => kayitlar[n] = kayit.clone(),
            None => kayitlar.push(kayit.clone()),
        }
        self.depo.kaydet(&kayitlar)?;
        // Kapalıyken yeniden kurulduysa eski kapalı kopya (SkillLB'nin) artık gereksiz.
        if let Ok(Some(kapali)) = self.kapali_varsa() {
            if let Ok((p, t)) = oge(&kapali, id) {
                if t != Tur::Yok {
                    let _ = sil_oge(&p);
                }
            }
        }
        Ok(kayit)
    }

    /// Kayıtlı ya da elle eklenmiş skill'i kaldırır; kapalı kopyası varsa onu da.
    /// SkillLB'nin kurduğu klasör silinir; kullanıcının klasörü (elle eklenmiş ya da kayıt
    /// etkin değilken oluşturulmuş) `veri/yedek/<hedef>/` içine taşınır, kalıcı silinmez.
    /// Klasör önce tek `rename` ile kenara alınır: dosya kilitliyse `IzinReddi` döner ve hiçbir şey değişmez.
    pub fn kaldir(&self, skill_id: &str) -> Result<(), Hata> {
        skill_id_dogrula(skill_id)?;
        self.sohbet_degil()?;
        let _k = kilit();
        let mut kayitlar = self.depo.yukle()?;
        let sira = kayitlar.iter().position(|k| k.skill_id == skill_id && k.hedef == self.hedef);
        let mut bulundu = sira.is_some();
        let bizim = Self::bizim_mi(&kayitlar, self.hedef, skill_id);

        let (yol, tur) = oge(&self.kok, skill_id)?;
        // Kaydı olmayan öğe yalnızca `elle_eklenenler`in gösterdiği türdense (içinde `SKILL.md`
        // olan klasör ya da bağlantı) kaldırılır; kullanıcının başka klasörleri/dosyaları
        // arayüzden gelen bir istekle yerinden oynatılamaz.
        if sira.is_none() && tur != Tur::Yok && !skill_md_var(&yol) {
            return Err(gecersiz(format!(
                "{skill_id} bir skill klasörü değil (içinde SKILL.md yok), SkillLB ona dokunmaz. Gerekirse klasörü elle taşı."
            )));
        }
        if tur != Tur::Yok {
            self.kaldir_oge(&yol, tur, bizim && tur == Tur::Klasor)?;
            bulundu = true;
        }
        if let Some(kapali) = self.kapali_varsa()? {
            let (yol, tur) = oge(&kapali, skill_id)?;
            if tur != Tur::Yok {
                // `veri/kapali` yalnızca SkillLB'nin kapattığı skill'leri tutar.
                self.kaldir_oge(&yol, tur, true)?;
                bulundu = true;
            }
        }
        if !bulundu {
            return Err(gecersiz(format!("{skill_id} bulunamadı")));
        }
        if let Some(n) = sira {
            kayitlar.remove(n);
            self.depo.kaydet(&kayitlar)?;
        }
        Ok(())
    }

    /// Bağlantıysa yalnız bağlantı kalkar (hedefine dokunulmaz); `sil` ise kenara alınıp
    /// silinir; değilse yedeğe taşınır.
    fn kaldir_oge(&self, yol: &Path, tur: Tur, sil: bool) -> Result<(), Hata> {
        if tur == Tur::Baglanti {
            return Ok(sil_oge(yol)?);
        }
        if !sil {
            self.yedekle(yol)?;
            return Ok(());
        }
        let cop = self.kenara_al(yol, "silinen")?;
        // Kenara alındıktan sonra skill artık görünmez; silme yarıda kalırsa geride skill değil
        // çöp kalır, `artiklari_temizle` onu toplar.
        copu_sil(&cop);
        Ok(())
    }

    /// `kok/<id>` → `veri/kapali/<hedef>/<id>`, kayıt `Kapali` olur.
    pub fn kapat(&self, skill_id: &str) -> Result<(), Hata> {
        skill_id_dogrula(skill_id)?;
        self.sohbet_degil()?;
        let _k = kilit();
        let mut kayitlar = self.depo.yukle()?;
        let n = kayitlar
            .iter()
            .position(|k| k.skill_id == skill_id && k.hedef == self.hedef && k.durum == KayitDurumu::Etkin)
            .ok_or_else(|| gecersiz(format!("{skill_id} kurulu ve açık değil")))?;
        let (kaynak, tur) = oge(&self.kok, skill_id)?;
        if tur == Tur::Yok {
            return Err(gecersiz(format!("{skill_id} klasörü bulunamadı")));
        }
        let kapali = self.kapali_klasoru()?;
        let (hedef, hedef_turu) = oge(&kapali, skill_id)?;
        if hedef_turu != Tur::Yok {
            return Err(Hata::HedefDolu(hedef.display().to_string()));
        }
        tasi(&kaynak, &hedef)?;
        kayitlar[n].durum = KayitDurumu::Kapali;
        if let Err(e) = self.depo.kaydet(&kayitlar) {
            let _ = tasi(&hedef, &kaynak);
            return Err(e);
        }
        Ok(())
    }

    /// `veri/kapali/<hedef>/<id>` → `kok/<id>`, kayıt `Etkin` olur.
    pub fn ac(&self, skill_id: &str) -> Result<(), Hata> {
        skill_id_dogrula(skill_id)?;
        self.sohbet_degil()?;
        let _k = kilit();
        let mut kayitlar = self.depo.yukle()?;
        let n = kayitlar
            .iter()
            .position(|k| k.skill_id == skill_id && k.hedef == self.hedef && k.durum == KayitDurumu::Kapali)
            .ok_or_else(|| gecersiz(format!("{skill_id} kapalı değil")))?;
        let kapali = self.kapali_klasoru()?;
        let (kaynak, tur) = oge(&kapali, skill_id)?;
        if tur == Tur::Yok {
            return Err(gecersiz(format!("{skill_id} için kapalı kopya bulunamadı")));
        }
        fs::create_dir_all(&self.kok)?;
        let (hedef, hedef_turu) = oge(&self.kok, skill_id)?;
        if hedef_turu != Tur::Yok {
            return Err(Hata::HedefDolu(skill_id.into()));
        }
        tasi(&kaynak, &hedef)?;
        kayitlar[n].durum = KayitDurumu::Etkin;
        if let Err(e) = self.depo.kaydet(&kayitlar) {
            let _ = tasi(&hedef, &kaynak);
            return Err(e);
        }
        Ok(())
    }

    /// Uygulama bir işlemin ortasında kapandıysa (çökme, elektrik kesintisi) geride kalan
    /// artıkları siler. Açılışta her hedef için bir kez çağrılır; silinen öğe sayısını döner.
    ///
    /// Yalnızca SkillLB'nin oluşturduğu yerlere bakılır ve yalnızca `benzersiz()` adlandırma
    /// desenine uyan, en az bir saat önce oluşturulmuş öğeler silinir:
    /// `veri/gecici/*`, `veri/zip/.<id>-….zip.tmp` ve şu yan klasörlerin içi:
    /// `kok/.skilllb-gecici`, `veri/gecici/.skilllb-gecici`, `veri/kapali/<hedef>/.skilllb-gecici`,
    /// `veri/yedek/<hedef>/.skilllb-gecici`. Yedekler (`veri/yedek/<hedef>/*`) silinmez.
    /// Bağlantıların içine girilmez; bağlantı olan bir klasöre bakılmaz. Hatalar yok sayılır.
    pub fn artiklari_temizle(&self) -> Result<usize, Hata> {
        let _k = kilit();
        let simdi = simdi_ns();
        let gecici = self.veri.join("gecici");
        let mut sayi = 0;
        sayi += artik_sil(&self.veri, &gecici, gecici_desen, simdi);
        sayi += artik_sil(&self.veri, &self.veri.join("zip"), zip_desen, simdi);
        for ust in [gecici, self.veri.join("kapali").join(hedef_klasoru(self.hedef)), self.yedek_klasoru()] {
            sayi += yan_klasoru_temizle(&self.veri, &ust, simdi);
        }
        sayi += yan_klasoru_temizle(&self.kok, &self.kok, simdi);
        Ok(sayi)
    }

    /// `kok` altında `SKILL.md` içeren ama bu hedef için kayıtta olmayan klasörler.
    /// Adı geçerli bir skill kimliği olmayanlar (gizli klasörler dahil) listelenmez,
    /// çünkü `kaldir` onları kabul etmez.
    pub fn elle_eklenenler(&self) -> Result<Vec<ElleEklenmis>, Hata> {
        // Kurulum yerleştirme ile kayıt arasındayken yeni klasör "elle eklenmiş" görünmesin.
        let _k = kilit();
        if !var_mi(&self.kok)? {
            return Ok(Vec::new());
        }
        let kayitlar = self.depo.yukle()?;
        let gk = fs::canonicalize(&self.kok)?;
        let mut sonuc = Vec::new();
        for e in fs::read_dir(&gk)? {
            let e = e?;
            let Ok(ad) = e.file_name().into_string() else { continue };
            if skill_id_dogrula(&ad).is_err()
                || kayitlar.iter().any(|k| k.hedef == self.hedef && k.skill_id == ad)
            {
                continue;
            }
            if skill_md_var(&e.path()) {
                sonuc.push(ElleEklenmis { yol: self.kok.join(&ad), ad });
            }
        }
        sonuc.sort_by(|a, b| a.ad.cmp(&b.ad));
        Ok(sonuc)
    }
}

/// `yol/SKILL.md` bir dosya mı (bağlantı izlenerek; `elle_eklenenler` ile aynı kural)?
fn skill_md_var(yol: &Path) -> bool {
    fs::metadata(yol.join("SKILL.md")).map(|m| m.is_file()).unwrap_or(false)
}

/// `kok` altındaki `klasor`un içinde `desen`e uyan ve `ARTIK_YASI_NS`ten eski öğeleri siler.
/// `klasor` (ya da kök altındaki herhangi bir ara bileşen) bir bağlantıysa hiçbir şey yapılmaz.
fn artik_sil(kok: &Path, klasor: &Path, desen: fn(&str) -> Option<u128>, simdi: u128) -> usize {
    let Ok(gercek) = gercek_alt_yol(kok, klasor) else { return 0 };
    let Ok(liste) = fs::read_dir(&gercek) else { return 0 };
    let mut sayi = 0;
    for e in liste.flatten() {
        let Ok(ad) = e.file_name().into_string() else { continue };
        let Some(ns) = desen(&ad) else { continue };
        if simdi.saturating_sub(ns) < ARTIK_YASI_NS {
            continue;
        }
        // `gercek` bağlantısız; `ad` tek bileşen. `sil_oge` bağlantıyı izlemeden siler.
        if sil_oge(&gercek.join(&ad)).is_ok() {
            sayi += 1;
        }
    }
    sayi
}

/// `ust/.skilllb-gecici` içindeki eski artıkları siler, boş kaldıysa yan klasörü de kaldırır.
/// `ust` kökün kendisi olabilir (`kok/.skilllb-gecici`).
fn yan_klasoru_temizle(kok: &Path, ust: &Path, simdi: u128) -> usize {
    let yan = ust.join(YAN_KLASOR);
    let sayi = artik_sil(kok, &yan, gecici_desen, simdi);
    if let Ok(g) = gercek_alt_yol(kok, &yan) {
        let _ = fs::remove_dir(g); // yalnız boşsa
    }
    sayi
}

/// Bütün hedeflerin yedeklerinin üst klasörü: `veri/yedek` (bkz. `Kurucu::yedek_klasoru`).
pub fn yedek_ana_klasoru(veri: &Path) -> PathBuf {
    veri.join("yedek")
}

/// `veri/zip/<id>.zip` (içinde `<id>/...`). Önce gizli bir geçici dosyaya yazılır,
/// sonra yerine konur; yarıda kalırsa eski zip bozulmaz.
pub fn zip_hazirla(veri: &Path, i: &KurIstegi, ind: &dyn Indirici) -> Result<PathBuf, Hata> {
    use zip::write::SimpleFileOptions;
    istek_dogrula(i)?;
    let id = i.skill_id.as_str();
    let zip_lex = veri.join("zip");
    klasor_hazirla(veri, &zip_lex)?;
    let son_lex = zip_lex.join(format!("{id}.zip"));
    let son = gercek_alt_yol(veri, &son_lex)?;
    let gecici = gercek_alt_yol(veri, &zip_lex.join(format!(".{id}-{}.zip.tmp", benzersiz())))?;
    let zip_hatasi = |e: zip::result::ZipError| Hata::Io(e.to_string());
    let sonuc = (|| -> Result<(), Hata> {
        let f = OpenOptions::new().write(true).create_new(true).open(&gecici)?;
        let mut z = zip::ZipWriter::new(f);
        let se = SimpleFileOptions::default().compression_method(zip::CompressionMethod::Deflated);
        let mut toplam = 0;
        for d in &i.dosyalar {
            let url = ham_url(&i.repo, &i.sha, &i.yol, d)?;
            let icerik = ind.indir(&url)?;
            toplama_ekle(&mut toplam, icerik.len(), EN_BUYUK_TOPLAM)?;
            z.start_file(format!("{id}/{d}"), se).map_err(zip_hatasi)?;
            z.write_all(&icerik)?;
        }
        z.finish().map_err(zip_hatasi)?.sync_all()?;
        Ok(())
    })();
    if let Err(e) = sonuc.and_then(|()| Ok(fs::rename(&gecici, &son)?)) {
        let _ = fs::remove_file(&gecici);
        return Err(e);
    }
    Ok(son_lex)
}

/// Claude Desktop sohbet tarafına elle (rehberle) yüklenen skill'i kaydeder.
pub fn rehberli_kaydet(depo: &KayitDeposu, skill_id: &str, sha: &str) -> Result<KurulumKaydi, Hata> {
    skill_id_dogrula(skill_id)?;
    sha_dogrula(sha)?;
    let _k = kilit();
    let mut kayitlar = depo.yukle()?;
    let kayit = KurulumKaydi {
        skill_id: skill_id.into(),
        hedef: Hedef::ClaudeSohbet,
        sha: sha.into(),
        kurulma: simdi_rfc3339(),
        durum: KayitDurumu::Rehberli,
    };
    match kayitlar.iter().position(|k| k.skill_id == skill_id && k.hedef == Hedef::ClaudeSohbet) {
        Some(n) => kayitlar[n] = kayit.clone(),
        None => kayitlar.push(kayit.clone()),
    }
    depo.kaydet(&kayitlar)?;
    Ok(kayit)
}

pub fn rehberli_sil(depo: &KayitDeposu, skill_id: &str) -> Result<(), Hata> {
    skill_id_dogrula(skill_id)?;
    let _k = kilit();
    let mut kayitlar = depo.yukle()?;
    let once = kayitlar.len();
    kayitlar.retain(|k| !(k.skill_id == skill_id && k.hedef == Hedef::ClaudeSohbet));
    if kayitlar.len() != once {
        depo.kaydet(&kayitlar)?;
    }
    Ok(())
}

/// `kayitlari_al` yanıtındaki tek satır: kaydın alanları ve klasörünün yerinde olup olmadığı.
#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct KayitYaniti {
    #[serde(flatten)]
    pub kayit: KurulumKaydi,
    /// Etkin/kapalı kayıtta klasör yerinde mi; rehberli kayıtta klasör olmadığı için `null`.
    pub klasor_var: Option<bool>,
}

/// Her kaydın klasörü yerinde mi? Etkin kayıtta `kok/<id>`, kapalı kayıtta `veri/kapali/<hedef>/<id>`
/// aranır. Yalnız okur. Rehberli kayıtların klasörü yoktur (`None`). Hedefin kökü bilinmiyorsa
/// (araç bulunamadı) ya da bakarken hata olursa emin olunamaz, `true` sayılır. Geçersiz kimlik `false`.
pub fn klasor_durumlari(kayitlar: Vec<KurulumKaydi>, kokler: &[(Hedef, PathBuf)], veri: &Path) -> Vec<KayitYaniti> {
    kayitlar
        .into_iter()
        .map(|kayit| {
            let klasor_var = match kayit.durum {
                KayitDurumu::Rehberli => None,
                _ if skill_id_dogrula(&kayit.skill_id).is_err() => Some(false),
                KayitDurumu::Etkin => Some(match kokler.iter().find(|(h, _)| *h == kayit.hedef) {
                    None => true,
                    Some((_, kok)) => oge(kok, &kayit.skill_id).map(|(_, t)| t != Tur::Yok).unwrap_or(true),
                }),
                KayitDurumu::Kapali => {
                    let kapali = veri.join("kapali").join(hedef_klasoru(kayit.hedef));
                    Some(oge(&kapali, &kayit.skill_id).map(|(_, t)| t != Tur::Yok).unwrap_or(true))
                }
            };
            KayitYaniti { kayit, klasor_var }
        })
        .collect()
}

#[cfg(test)]
mod testler {
    use super::*;
    use crate::kayit::KayitDurumu;
    use std::fs;
    use std::sync::Mutex;
    use std::sync::atomic::{AtomicUsize, Ordering};

    const SHA1: &str = "1111111111111111111111111111111111111111";
    const SHA2: &str = "2222222222222222222222222222222222222222";

    /// Her dosya için `"<etiket>:<dosya adı>"` döndürür; istenirse n. çağrıda `Ag` hatası verir.
    struct Sahte {
        etiket: &'static str,
        hata_cagrisi: Option<usize>,
        cagri: AtomicUsize,
        urller: Mutex<Vec<String>>,
    }

    impl Sahte {
        fn yeni(etiket: &'static str) -> Self {
            Sahte { etiket, hata_cagrisi: None, cagri: AtomicUsize::new(0), urller: Mutex::new(vec![]) }
        }
        fn hatali(etiket: &'static str, n: usize) -> Self {
            Sahte { hata_cagrisi: Some(n), ..Sahte::yeni(etiket) }
        }
        fn cagri(&self) -> usize {
            self.cagri.load(Ordering::SeqCst)
        }
    }

    impl Indirici for Sahte {
        fn indir(&self, url: &str) -> Result<Vec<u8>, Hata> {
            let n = self.cagri.fetch_add(1, Ordering::SeqCst) + 1;
            self.urller.lock().unwrap().push(url.to_string());
            if self.hata_cagrisi == Some(n) {
                return Err(Hata::Ag("bağlantı koptu".into()));
            }
            Ok(format!("{}:{}", self.etiket, url.rsplit('/').next().unwrap()).into_bytes())
        }
    }

    struct Ortam {
        t: tempfile::TempDir,
        kok: PathBuf,
        veri: PathBuf,
        depo: KayitDeposu,
    }

    fn ortam() -> Ortam {
        ortam_kok(&["kok", "skills"])
    }

    fn ortam_kok(parcalar: &[&str]) -> Ortam {
        let t = tempfile::tempdir().unwrap();
        let mut kok = t.path().to_path_buf();
        for p in parcalar {
            kok.push(p);
        }
        let veri = t.path().join("veri");
        let depo = KayitDeposu::yeni(veri.join("kayitlar.json"));
        Ortam { t, kok, veri, depo }
    }

    fn kurucu<'a>(o: &'a Ortam, ind: &'a dyn Indirici) -> Kurucu<'a> {
        Kurucu { kok: o.kok.clone(), veri: o.veri.clone(), hedef: Hedef::Claude, indirici: ind, depo: &o.depo }
    }

    fn istek(sha: &str, dosyalar: &[&str]) -> KurIstegi {
        KurIstegi {
            skill_id: "pdf".into(),
            repo: "anthropics/skills".into(),
            sha: sha.into(),
            yol: "skills/pdf".into(),
            dosyalar: dosyalar.iter().map(|s| s.to_string()).collect(),
            uzerine_yaz: false,
        }
    }

    fn iki_dosya(sha: &str) -> KurIstegi {
        istek(sha, &["SKILL.md", "scripts/a.py"])
    }

    fn oku(p: &Path) -> String {
        fs::read_to_string(p).unwrap()
    }

    fn bos_mu(p: &Path) -> bool {
        !p.exists() || fs::read_dir(p).unwrap().next().is_none()
    }

    #[test]
    fn klasor_durumlari_kayip_klasoru_bulur() {
        let o = ortam();
        let s = Sahte::yeni("v1");
        let k = kurucu(&o, &s);
        k.kur(&iki_dosya(SHA1)).unwrap();
        let mut ikinci = iki_dosya(SHA1);
        ikinci.skill_id = "kapali-olan".into();
        k.kur(&ikinci).unwrap();
        k.kapat("kapali-olan").unwrap();
        let mut ucuncu = iki_dosya(SHA1);
        ucuncu.skill_id = "silinen".into();
        k.kur(&ucuncu).unwrap();
        fs::remove_dir_all(o.kok.join("silinen")).unwrap();
        let mut kayitlar = o.depo.yukle().unwrap();
        kayitlar.push(KurulumKaydi {
            skill_id: "rehberli-olan".into(),
            hedef: Hedef::ClaudeSohbet,
            sha: SHA1.into(),
            kurulma: "2026-11-14T10:00:00Z".into(),
            durum: KayitDurumu::Rehberli,
        });
        kayitlar.push(KurulumKaydi {
            skill_id: "..".into(),
            hedef: Hedef::Claude,
            sha: SHA1.into(),
            kurulma: "2026-11-14T10:00:00Z".into(),
            durum: KayitDurumu::Etkin,
        });
        kayitlar.push(KurulumKaydi {
            skill_id: "ag".into(),
            hedef: Hedef::Antigravity,
            sha: SHA1.into(),
            kurulma: "2026-11-14T10:00:00Z".into(),
            durum: KayitDurumu::Etkin,
        });

        let sonuc = klasor_durumlari(kayitlar, &[(Hedef::Claude, o.kok.clone())], &o.veri);
        let durum: Vec<(&str, Option<bool>)> = sonuc.iter().map(|r| (r.kayit.skill_id.as_str(), r.klasor_var)).collect();
        assert_eq!(
            durum,
            vec![
                ("pdf", Some(true)),
                ("kapali-olan", Some(true)),
                ("silinen", Some(false)),
                ("rehberli-olan", None),
                ("..", Some(false)),
                ("ag", Some(true))
            ]
        );
        assert!(serde_json::to_value(&sonuc[3]).unwrap()["klasor_var"].is_null());
        // Yanıt kaydın alanlarını düz taşır, yanına `klasor_var` ekler.
        let json = serde_json::to_value(&sonuc[2]).unwrap();
        assert_eq!(json["skill_id"], "silinen");
        assert_eq!(json["klasor_var"], false);
        // Kapalı kopya silinirse kapalı kayıt da kayıp görünür.
        fs::remove_dir_all(o.veri.join("kapali").join("claude").join("kapali-olan")).unwrap();
        let sonuc = klasor_durumlari(o.depo.yukle().unwrap(), &[(Hedef::Claude, o.kok.clone())], &o.veri);
        assert_eq!(sonuc.iter().find(|r| r.kayit.skill_id == "kapali-olan").unwrap().klasor_var, Some(false));
    }

    #[test]
    fn kur_dosyalari_yazar_kayit_ekler() {
        let o = ortam();
        let s = Sahte::yeni("v1");
        let k = kurucu(&o, &s).kur(&iki_dosya(SHA1)).unwrap();
        assert_eq!(oku(&o.kok.join("pdf").join("SKILL.md")), "v1:SKILL.md");
        assert_eq!(oku(&o.kok.join("pdf").join("scripts").join("a.py")), "v1:a.py");
        assert_eq!(k.durum, KayitDurumu::Etkin);
        assert_eq!(k.sha, SHA1);
        let kayitlar = o.depo.yukle().unwrap();
        assert_eq!(kayitlar, vec![k]);
        assert!(bos_mu(&o.veri.join("gecici")));
        assert_eq!(
            s.urller.lock().unwrap()[1],
            format!("https://raw.githubusercontent.com/anthropics/skills/{SHA1}/skills/pdf/scripts/a.py")
        );
    }

    #[test]
    fn kur_yabanci_klasore_yazmaz() {
        let o = ortam();
        fs::create_dir_all(o.kok.join("pdf")).unwrap();
        fs::write(o.kok.join("pdf").join("benim.md"), "benim").unwrap();
        let s = Sahte::yeni("v1");
        let r = kurucu(&o, &s).kur(&iki_dosya(SHA1));
        assert!(matches!(r, Err(Hata::HedefDolu(_))), "{r:?}");
        assert_eq!(s.cagri(), 0);
        assert_eq!(oku(&o.kok.join("pdf").join("benim.md")), "benim");
        assert!(!o.kok.join("pdf").join("SKILL.md").exists());
        assert!(o.depo.yukle().unwrap().is_empty());

        let mut i = iki_dosya(SHA1);
        i.uzerine_yaz = true;
        kurucu(&o, &s).kur(&i).unwrap();
        assert_eq!(oku(&o.kok.join("pdf").join("SKILL.md")), "v1:SKILL.md");
        assert!(!o.kok.join("pdf").join("benim.md").exists());
        assert!(bos_mu(&o.veri.join("gecici")));
    }

    #[test]
    fn kur_yarida_kalirsa_iz_birakmaz() {
        let o = ortam();
        let s = Sahte::hatali("v1", 2);
        let r = kurucu(&o, &s).kur(&iki_dosya(SHA1));
        assert!(matches!(r, Err(Hata::Ag(_))), "{r:?}");
        assert!(!o.kok.join("pdf").exists());
        assert!(bos_mu(&o.veri.join("gecici")));
        assert!(o.depo.yukle().unwrap().is_empty());
    }

    #[test]
    fn guncelle_hata_eskiyi_korur() {
        let o = ortam();
        kurucu(&o, &Sahte::yeni("v1")).kur(&iki_dosya(SHA1)).unwrap();
        let r = kurucu(&o, &Sahte::hatali("v2", 2)).kur(&iki_dosya(SHA2));
        assert!(matches!(r, Err(Hata::Ag(_))));
        assert_eq!(oku(&o.kok.join("pdf").join("SKILL.md")), "v1:SKILL.md");
        assert_eq!(oku(&o.kok.join("pdf").join("scripts").join("a.py")), "v1:a.py");
        let kayitlar = o.depo.yukle().unwrap();
        assert_eq!(kayitlar.len(), 1);
        assert_eq!(kayitlar[0].sha, SHA1);
        assert!(bos_mu(&o.veri.join("gecici")));
    }

    #[test]
    fn guncelle_yeni_surumu_yazar() {
        let o = ortam();
        kurucu(&o, &Sahte::yeni("v1")).kur(&iki_dosya(SHA1)).unwrap();
        // Kayıtlı ve etkin: üzerine yazma onayı gerekmez.
        kurucu(&o, &Sahte::yeni("v2")).kur(&istek(SHA2, &["SKILL.md"])).unwrap();
        assert_eq!(oku(&o.kok.join("pdf").join("SKILL.md")), "v2:SKILL.md");
        assert!(!o.kok.join("pdf").join("scripts").exists(), "eski sürümün dosyaları kalmamalı");
        let kayitlar = o.depo.yukle().unwrap();
        assert_eq!(kayitlar.len(), 1);
        assert_eq!(kayitlar[0].sha, SHA2);
        assert!(bos_mu(&o.veri.join("gecici")));
    }

    #[test]
    fn kur_kotu_yol_reddedilir() {
        let o = ortam();
        let s = Sahte::yeni("v1");
        let k = kurucu(&o, &s);
        let mut kotuler = vec![istek(SHA1, &["SKILL.md", "../../x"]), istek(SHA1, &["SKILL.md", "a\\b"])];
        let mut i = iki_dosya(SHA1);
        i.skill_id = "../x".into();
        kotuler.push(i);
        let mut i = iki_dosya(SHA1);
        i.repo = "a/b/c".into();
        kotuler.push(i);
        let mut i = iki_dosya(SHA1);
        i.sha = "main".into();
        kotuler.push(i);
        let mut i = iki_dosya(SHA1);
        i.yol = "../skills".into();
        kotuler.push(i);
        for i in kotuler {
            assert!(matches!(k.kur(&i), Err(Hata::Gecersiz(_))), "{i:?}");
        }
        assert_eq!(s.cagri(), 0);
        assert!(!o.kok.exists() || bos_mu(&o.kok));
    }

    #[test]
    fn kur_buyuk_kucuk_harf_cakismasi() {
        let o = ortam();
        let s = Sahte::yeni("v1");
        let k = kurucu(&o, &s);
        for d in [
            &["SKILL.md", "skill.md"][..],
            &["SKILL.md", "a/x.md", "A/X.md"],
            &["SKILL.md", "SKILL.md"],
            &["SKILL.md", "a", "a/b"],
        ] {
            assert!(matches!(k.kur(&istek(SHA1, d)), Err(Hata::Gecersiz(_))), "{d:?}");
        }
        assert_eq!(s.cagri(), 0);
    }

    #[test]
    fn kur_skill_md_zorunlu() {
        let o = ortam();
        let s = Sahte::yeni("v1");
        let k = kurucu(&o, &s);
        assert!(matches!(k.kur(&istek(SHA1, &[])), Err(Hata::Gecersiz(_))));
        assert!(matches!(k.kur(&istek(SHA1, &["README.md"])), Err(Hata::Gecersiz(_))));
        assert!(matches!(k.kur(&istek(SHA1, &["alt/SKILL.md"])), Err(Hata::Gecersiz(_))));
        assert_eq!(s.cagri(), 0);
    }

    #[test]
    fn kur_sohbet_hedefi_gecersiz() {
        let o = ortam();
        let s = Sahte::yeni("v1");
        let mut k = kurucu(&o, &s);
        k.hedef = Hedef::ClaudeSohbet;
        assert!(matches!(k.kur(&iki_dosya(SHA1)), Err(Hata::Gecersiz(_))));
        assert_eq!(s.cagri(), 0);
    }

    #[test]
    fn kur_turkce_yol() {
        let o = ortam_kok(&["Ayşe Ç", "skills"]);
        kurucu(&o, &Sahte::yeni("v1")).kur(&istek(SHA1, &["SKILL.md", "örnekler/çğış.md"])).unwrap();
        assert_eq!(oku(&o.kok.join("pdf").join("örnekler").join("çğış.md")), "v1:%C3%A7%C4%9F%C4%B1%C5%9F.md");
        assert_eq!(o.depo.yukle().unwrap().len(), 1);
    }

    #[test]
    fn kur_bozuk_kayitta_hicbir_sey_yapmaz() {
        let o = ortam();
        fs::create_dir_all(&o.veri).unwrap();
        fs::write(o.depo.dosya(), "{bozuk").unwrap();
        let s = Sahte::yeni("v1");
        assert!(kurucu(&o, &s).kur(&iki_dosya(SHA1)).is_err());
        assert_eq!(s.cagri(), 0);
        assert!(!o.kok.join("pdf").exists());
        assert_eq!(oku(o.depo.dosya()), "{bozuk");
    }

    #[test]
    fn kapat_ac() {
        let o = ortam();
        let s = Sahte::yeni("v1");
        let k = kurucu(&o, &s);
        k.kur(&iki_dosya(SHA1)).unwrap();
        k.kapat("pdf").unwrap();
        assert!(!o.kok.join("pdf").exists());
        let kapali = o.veri.join("kapali").join("claude").join("pdf");
        assert_eq!(oku(&kapali.join("SKILL.md")), "v1:SKILL.md");
        assert_eq!(o.depo.yukle().unwrap()[0].durum, KayitDurumu::Kapali);
        // Kapalıyken bir daha kapatılamaz; açıkken bir daha açılamaz.
        assert!(k.kapat("pdf").is_err());

        k.ac("pdf").unwrap();
        assert!(!kapali.exists());
        assert_eq!(oku(&o.kok.join("pdf").join("scripts").join("a.py")), "v1:a.py");
        assert_eq!(o.depo.yukle().unwrap()[0].durum, KayitDurumu::Etkin);
        assert!(k.ac("pdf").is_err());
        assert!(matches!(k.kapat("../x"), Err(Hata::Gecersiz(_))));
    }

    #[test]
    fn ac_hedef_doluysa_yazmaz() {
        let o = ortam();
        let s = Sahte::yeni("v1");
        let k = kurucu(&o, &s);
        k.kur(&iki_dosya(SHA1)).unwrap();
        k.kapat("pdf").unwrap();
        fs::create_dir_all(o.kok.join("pdf")).unwrap();
        fs::write(o.kok.join("pdf").join("yeni.md"), "yeni").unwrap();
        assert!(matches!(k.ac("pdf"), Err(Hata::HedefDolu(_))));
        assert_eq!(oku(&o.kok.join("pdf").join("yeni.md")), "yeni");
        assert!(o.veri.join("kapali").join("claude").join("pdf").join("SKILL.md").exists());
    }

    #[test]
    fn kaldir_kayitli() {
        let o = ortam();
        let s = Sahte::yeni("v1");
        let k = kurucu(&o, &s);
        k.kur(&iki_dosya(SHA1)).unwrap();
        k.kaldir("pdf").unwrap();
        assert!(!o.kok.join("pdf").exists());
        assert!(o.depo.yukle().unwrap().is_empty());
        assert!(bos_mu(&o.veri.join("gecici")));
        assert!(matches!(k.kaldir("../x"), Err(Hata::Gecersiz(_))));
        assert!(matches!(k.kaldir("pdf"), Err(Hata::Gecersiz(_))));
    }

    #[test]
    fn kaldir_kapali() {
        let o = ortam();
        let s = Sahte::yeni("v1");
        let k = kurucu(&o, &s);
        k.kur(&iki_dosya(SHA1)).unwrap();
        k.kapat("pdf").unwrap();
        k.kaldir("pdf").unwrap();
        assert!(!o.veri.join("kapali").join("claude").join("pdf").exists());
        assert!(o.depo.yukle().unwrap().is_empty());
    }

    #[test]
    fn kaldir_elle_eklenmis() {
        let o = ortam();
        fs::create_dir_all(o.kok.join("benim").join("alt")).unwrap();
        fs::write(o.kok.join("benim").join("SKILL.md"), "x").unwrap();
        fs::write(o.kok.join("benim").join("alt").join("b.md"), "x").unwrap();
        fs::create_dir_all(o.kok.join("komsu")).unwrap();
        let s = Sahte::yeni("v1");
        kurucu(&o, &s).kaldir("benim").unwrap();
        assert!(!o.kok.join("benim").exists());
        assert!(o.kok.join("komsu").exists());
        assert!(matches!(kurucu(&o, &s).kaldir("../x"), Err(Hata::Gecersiz(_))));
        assert!(matches!(kurucu(&o, &s).kaldir(""), Err(Hata::Gecersiz(_))));
    }

    #[test]
    fn kaldir_kayitsiz_skill_olmayan_ogeye_dokunmaz() {
        // Arayüz (ör. kötü niyetli içerik) kayıtsız, SKILL.md'siz bir klasörü ya da dosyayı
        // "elle eklenmiş skill" diye kaldıramaz; elle_eklenenler'in gösterdiğiyle aynı kural.
        let o = ortam();
        fs::create_dir_all(o.kok.join("projeler").join("alt")).unwrap();
        fs::write(o.kok.join("projeler").join("alt").join("a.txt"), "x").unwrap();
        fs::write(o.kok.join("notlar"), "dosya").unwrap();
        let s = Sahte::yeni("v1");
        let k = kurucu(&o, &s);
        assert!(matches!(k.kaldir("projeler"), Err(Hata::Gecersiz(_))));
        assert!(matches!(k.kaldir("notlar"), Err(Hata::Gecersiz(_))));
        assert_eq!(oku(&o.kok.join("projeler").join("alt").join("a.txt")), "x");
        assert_eq!(oku(&o.kok.join("notlar")), "dosya");
        assert!(yedekler(&o).is_empty());
    }

    #[test]
    fn elle_eklenenler_listesi() {
        let o = ortam();
        let s = Sahte::yeni("v1");
        let k = kurucu(&o, &s);
        assert!(k.elle_eklenenler().unwrap().is_empty(), "kök yokken boş liste");
        k.kur(&iki_dosya(SHA1)).unwrap();
        fs::create_dir_all(o.kok.join("benim")).unwrap();
        fs::write(o.kok.join("benim").join("SKILL.md"), "x").unwrap();
        fs::create_dir_all(o.kok.join("bos")).unwrap();
        fs::write(o.kok.join("dosya.md"), "x").unwrap();
        let l = k.elle_eklenenler().unwrap();
        let adlar: Vec<_> = l.iter().map(|e| e.ad.as_str()).collect();
        assert_eq!(adlar, vec!["benim"]);
        assert_eq!(l[0].yol, o.kok.join("benim"));
    }

    #[test]
    fn zip_icerigi() {
        let o = ortam();
        let s = Sahte::yeni("v1");
        let yol = zip_hazirla(&o.veri, &iki_dosya(SHA1), &s).unwrap();
        assert_eq!(yol, o.veri.join("zip").join("pdf.zip"));
        let mut z = zip::ZipArchive::new(fs::File::open(&yol).unwrap()).unwrap();
        let mut adlar: Vec<String> = (0..z.len()).map(|n| z.by_index(n).unwrap().name().to_string()).collect();
        adlar.sort();
        assert_eq!(adlar, vec!["pdf/SKILL.md", "pdf/scripts/a.py"]);
        let mut icerik = String::new();
        std::io::Read::read_to_string(&mut z.by_name("pdf/SKILL.md").unwrap(), &mut icerik).unwrap();
        assert_eq!(icerik, "v1:SKILL.md");
        // Tekrar hazırlanınca üzerine yazılır; yarıda kalırsa eski zip bozulmaz.
        zip_hazirla(&o.veri, &iki_dosya(SHA1), &s).unwrap();
        assert!(zip_hazirla(&o.veri, &iki_dosya(SHA1), &Sahte::hatali("v2", 2)).is_err());
        assert!(zip::ZipArchive::new(fs::File::open(&yol).unwrap()).unwrap().len() == 2);
        let adlar: Vec<_> = fs::read_dir(o.veri.join("zip")).unwrap().map(|e| e.unwrap().file_name()).collect();
        assert_eq!(adlar, vec!["pdf.zip"]);
        assert!(matches!(zip_hazirla(&o.veri, &istek(SHA1, &["../x"]), &s), Err(Hata::Gecersiz(_))));
    }

    #[test]
    fn rehberli_kaydet_sil() {
        let o = ortam();
        let k = rehberli_kaydet(&o.depo, "pdf", SHA1).unwrap();
        assert_eq!(k.durum, KayitDurumu::Rehberli);
        assert_eq!(k.hedef, Hedef::ClaudeSohbet);
        // Tekrar kaydetmek çift kayıt oluşturmaz, sha'yı günceller.
        rehberli_kaydet(&o.depo, "pdf", SHA2).unwrap();
        let l = o.depo.yukle().unwrap();
        assert_eq!(l.len(), 1);
        assert_eq!(l[0].sha, SHA2);
        assert!(matches!(rehberli_kaydet(&o.depo, "../x", SHA1), Err(Hata::Gecersiz(_))));
        assert!(matches!(rehberli_kaydet(&o.depo, "pdf", "main"), Err(Hata::Gecersiz(_))));
        rehberli_sil(&o.depo, "pdf").unwrap();
        assert!(o.depo.yukle().unwrap().is_empty());
    }

    #[test]
    fn rehberli_sil_diger_hedefe_dokunmaz() {
        let o = ortam();
        kurucu(&o, &Sahte::yeni("v1")).kur(&iki_dosya(SHA1)).unwrap();
        rehberli_kaydet(&o.depo, "pdf", SHA1).unwrap();
        rehberli_sil(&o.depo, "pdf").unwrap();
        let l = o.depo.yukle().unwrap();
        assert_eq!(l.len(), 1);
        assert_eq!(l[0].hedef, Hedef::Claude);
    }

    #[test]
    fn yeni_dosya_var_olana_yazmaz() {
        let t = tempfile::tempdir().unwrap();
        let p = t.path().join("a.md");
        fs::write(&p, "eski").unwrap();
        assert!(yeni_dosya_yaz(&p, b"yeni").is_err());
        assert_eq!(oku(&p), "eski");
        yeni_dosya_yaz(&t.path().join("b.md"), b"yeni").unwrap();
        assert_eq!(oku(&t.path().join("b.md")), "yeni");
    }

    #[test]
    fn kopyala_tasi_agaci_tasir() {
        // Farklı sürücüye taşıma yedeği (aynı sürücüde doğrudan çağrılarak denenir).
        let t = tempfile::tempdir().unwrap();
        let kaynak = t.path().join("a").join("pdf");
        fs::create_dir_all(kaynak.join("alt")).unwrap();
        fs::write(kaynak.join("SKILL.md"), "s").unwrap();
        fs::write(kaynak.join("alt").join("b.py"), "b").unwrap();
        fs::create_dir_all(t.path().join("b")).unwrap();
        let hedef = t.path().join("b").join("pdf");
        kopyala_tasi(&kaynak, &hedef).unwrap();
        assert!(!kaynak.exists());
        assert_eq!(oku(&hedef.join("alt").join("b.py")), "b");
        assert!(bos_mu(&t.path().join("a")), "kaynak tarafında artık kalmamalı");
        // Hedef varsa yazılmaz.
        fs::create_dir_all(&kaynak).unwrap();
        assert!(kopyala_tasi(&kaynak, &hedef).is_err());
        assert!(kaynak.exists());
    }

    #[cfg(windows)]
    fn junction(baglanti: &Path, hedef: &Path) {
        let ok = std::process::Command::new("cmd")
            .arg("/C")
            .arg("mklink")
            .arg("/J")
            .arg(baglanti)
            .arg(hedef)
            .stdout(std::process::Stdio::null())
            .status()
            .unwrap()
            .success();
        assert!(ok, "junction oluşturulamadı");
    }

    #[cfg(windows)]
    fn baglanti_mi(p: &Path) -> bool {
        fs::symlink_metadata(p).map(|m| m.file_type().is_symlink()).unwrap_or(false)
    }

    /// `<temp>/disari` içinde korunması gereken bir dosya.
    #[cfg(windows)]
    fn disari(o: &Ortam) -> PathBuf {
        let d = o.t.path().join("disari");
        fs::create_dir_all(&d).unwrap();
        fs::write(d.join("SKILL.md"), "dokunulmamalı").unwrap();
        d
    }

    #[cfg(windows)]
    #[test]
    fn kopyala_tasi_baglanti_reddeder() {
        let o = ortam();
        let d = disari(&o);
        fs::create_dir_all(&o.kok).unwrap();
        // Kaynağın kendisi bağlantı.
        junction(&o.kok.join("pdf"), &d);
        let hedef = o.t.path().join("hedef");
        assert!(matches!(kopyala_tasi(&o.kok.join("pdf"), &hedef), Err(Hata::IzinsizYol(_))));
        assert!(!hedef.exists());
        // Kaynağın içinde bağlantı var.
        fs::create_dir_all(o.kok.join("docx")).unwrap();
        fs::write(o.kok.join("docx").join("SKILL.md"), "x").unwrap();
        junction(&o.kok.join("docx").join("ic"), &d);
        assert!(matches!(kopyala_tasi(&o.kok.join("docx"), &hedef), Err(Hata::IzinsizYol(_))));
        assert!(!hedef.exists());
        assert!(o.kok.join("docx").join("SKILL.md").exists());
        assert_eq!(oku(&d.join("SKILL.md")), "dokunulmamalı");
    }

    #[cfg(windows)]
    #[test]
    fn kaldir_baglanti_yalniz_baglantiyi_siler() {
        let o = ortam();
        let d = disari(&o);
        fs::create_dir_all(&o.kok).unwrap();
        junction(&o.kok.join("pdf"), &d);
        let s = Sahte::yeni("v1");
        kurucu(&o, &s).kaldir("pdf").unwrap();
        assert!(fs::symlink_metadata(o.kok.join("pdf")).is_err());
        assert_eq!(oku(&d.join("SKILL.md")), "dokunulmamalı");
    }

    #[cfg(windows)]
    #[test]
    fn kapat_ac_baglanti_tasir() {
        let o = ortam();
        let d = disari(&o);
        let s = Sahte::yeni("v1");
        let k = kurucu(&o, &s);
        k.kur(&iki_dosya(SHA1)).unwrap();
        // Kullanıcı kurulu klasörü bir bağlantıyla değiştirmiş.
        fs::remove_dir_all(o.kok.join("pdf")).unwrap();
        junction(&o.kok.join("pdf"), &d);
        k.kapat("pdf").unwrap();
        let kapali = o.veri.join("kapali").join("claude").join("pdf");
        assert!(baglanti_mi(&kapali));
        assert!(fs::symlink_metadata(o.kok.join("pdf")).is_err());
        k.ac("pdf").unwrap();
        assert!(baglanti_mi(&o.kok.join("pdf")));
        assert_eq!(oku(&d.join("SKILL.md")), "dokunulmamalı");
    }

    #[cfg(windows)]
    #[test]
    fn kur_baglanti_uzerine_yaz_hedefi_korur() {
        let o = ortam();
        let d = disari(&o);
        fs::create_dir_all(&o.kok).unwrap();
        junction(&o.kok.join("pdf"), &d);
        let s = Sahte::yeni("v1");
        assert!(matches!(kurucu(&o, &s).kur(&iki_dosya(SHA1)), Err(Hata::HedefDolu(_))));
        let mut i = iki_dosya(SHA1);
        i.uzerine_yaz = true;
        kurucu(&o, &s).kur(&i).unwrap();
        assert!(!baglanti_mi(&o.kok.join("pdf")));
        assert_eq!(oku(&o.kok.join("pdf").join("SKILL.md")), "v1:SKILL.md");
        assert_eq!(oku(&d.join("SKILL.md")), "dokunulmamalı");
        assert!(!d.join("scripts").exists());
    }

    #[cfg(windows)]
    #[test]
    fn guncelle_eski_icindeki_baglantiyi_izlemez() {
        let o = ortam();
        let d = disari(&o);
        let s = Sahte::yeni("v1");
        kurucu(&o, &s).kur(&iki_dosya(SHA1)).unwrap();
        junction(&o.kok.join("pdf").join("ic"), &d);
        kurucu(&o, &Sahte::yeni("v2")).kur(&iki_dosya(SHA2)).unwrap();
        assert_eq!(oku(&o.kok.join("pdf").join("SKILL.md")), "v2:SKILL.md");
        assert_eq!(oku(&d.join("SKILL.md")), "dokunulmamalı");
        // Kaldırma da bağlantının içine girmez.
        junction(&o.kok.join("pdf").join("ic2"), &d);
        kurucu(&o, &s).kaldir("pdf").unwrap();
        assert_eq!(oku(&d.join("SKILL.md")), "dokunulmamalı");
    }

    #[cfg(windows)]
    #[test]
    fn kur_veri_baglantisi_reddedilir() {
        // `veri/gecici` dışarıyı gösteren bir bağlantıysa oraya yazılmaz.
        let o = ortam();
        let d = o.t.path().join("disari");
        fs::create_dir_all(&d).unwrap();
        fs::create_dir_all(&o.veri).unwrap();
        junction(&o.veri.join("gecici"), &d);
        let s = Sahte::yeni("v1");
        let r = kurucu(&o, &s).kur(&iki_dosya(SHA1));
        assert!(matches!(r, Err(Hata::IzinsizYol(_))), "{r:?}");
        assert!(bos_mu(&d));
        assert!(!o.kok.join("pdf").exists());
        // Zip klasörü için de aynı.
        junction(&o.veri.join("zip"), &d);
        assert!(matches!(zip_hazirla(&o.veri, &iki_dosya(SHA1), &s), Err(Hata::IzinsizYol(_))));
        assert!(bos_mu(&d));
    }

    #[cfg(windows)]
    #[test]
    fn kapat_kapali_klasoru_baglantiysa_reddedilir() {
        let o = ortam();
        let s = Sahte::yeni("v1");
        let k = kurucu(&o, &s);
        k.kur(&iki_dosya(SHA1)).unwrap();
        let d = o.t.path().join("disari");
        fs::create_dir_all(&d).unwrap();
        junction(&o.veri.join("kapali"), &d);
        assert!(matches!(k.kapat("pdf"), Err(Hata::IzinsizYol(_))));
        assert!(o.kok.join("pdf").join("SKILL.md").exists());
        assert!(bos_mu(&d));
        assert_eq!(o.depo.yukle().unwrap()[0].durum, KayitDurumu::Etkin);
    }

    #[cfg(windows)]
    #[test]
    fn kaldir_kilitli_dosya_izin_reddi() {
        use std::os::windows::fs::OpenOptionsExt;
        let o = ortam();
        let s = Sahte::yeni("v1");
        let k = kurucu(&o, &s);
        k.kur(&iki_dosya(SHA1)).unwrap();
        // Claude açıkken dosyayı paylaşımsız tutuyormuş gibi.
        let kilit = fs::OpenOptions::new()
            .read(true)
            .share_mode(0)
            .open(o.kok.join("pdf").join("scripts").join("a.py"))
            .unwrap();
        let r = k.kaldir("pdf");
        assert!(matches!(r, Err(Hata::IzinReddi(_))), "{r:?}");
        assert!(r.unwrap_err().to_string().contains("kapatıp tekrar dene"));
        assert_eq!(oku(&o.kok.join("pdf").join("SKILL.md")), "v1:SKILL.md");
        assert_eq!(o.depo.yukle().unwrap().len(), 1);
        drop(kilit);
        k.kaldir("pdf").unwrap();
        assert!(!o.kok.join("pdf").exists());
    }

    /// `veri/yedek/claude` altındaki yedeklerin adları.
    fn yedekler(o: &Ortam) -> Vec<String> {
        let y = o.veri.join("yedek").join("claude");
        if !y.exists() {
            return vec![];
        }
        let mut v: Vec<String> = fs::read_dir(&y)
            .unwrap()
            .map(|e| e.unwrap().file_name().into_string().unwrap())
            .filter(|a| !a.starts_with('.'))
            .collect();
        v.sort();
        v
    }

    #[test]
    fn kur_uzerine_yaz_yabanci_klasoru_yedekler() {
        // Kullanıcının kendi klasörü onayla değiştirilince kalıcı silinmez, yedeğe taşınır.
        let o = ortam();
        fs::create_dir_all(o.kok.join("pdf").join("alt")).unwrap();
        fs::write(o.kok.join("pdf").join("alt").join("benim.md"), "benim").unwrap();
        let mut i = iki_dosya(SHA1);
        i.uzerine_yaz = true;
        let s = Sahte::yeni("v1");
        let k = kurucu(&o, &s);
        k.kur(&i).unwrap();
        assert_eq!(oku(&o.kok.join("pdf").join("SKILL.md")), "v1:SKILL.md");
        let y = yedekler(&o);
        assert_eq!(y.len(), 1, "{y:?}");
        assert!(y[0].starts_with("pdf-"));
        let yedek = k.yedek_klasoru().join(&y[0]);
        assert_eq!(oku(&yedek.join("alt").join("benim.md")), "benim");
        assert!(bos_mu(&o.veri.join("gecici")));
        // Kendi kurduğumuz sürümün güncellemesi yedek bırakmaz.
        kurucu(&o, &Sahte::yeni("v2")).kur(&iki_dosya(SHA2)).unwrap();
        assert_eq!(yedekler(&o).len(), 1);
    }

    #[test]
    fn kaldir_elle_eklenmis_yedekler_kayitli_yedeklemez() {
        let o = ortam();
        fs::create_dir_all(o.kok.join("benim")).unwrap();
        fs::write(o.kok.join("benim").join("SKILL.md"), "benim").unwrap();
        let s = Sahte::yeni("v1");
        let k = kurucu(&o, &s);
        k.kaldir("benim").unwrap();
        assert!(!o.kok.join("benim").exists());
        let y = yedekler(&o);
        assert_eq!(y.len(), 1, "{y:?}");
        assert_eq!(oku(&k.yedek_klasoru().join(&y[0]).join("SKILL.md")), "benim");
        // Uygulamanın kurduğu skill yeniden indirilebilir: yedeklenmez.
        k.kur(&iki_dosya(SHA1)).unwrap();
        k.kaldir("pdf").unwrap();
        assert_eq!(yedekler(&o).len(), 1);
        // Aynı adla ikinci yedek öncekini ezmez.
        fs::create_dir_all(o.kok.join("benim")).unwrap();
        fs::write(o.kok.join("benim").join("SKILL.md"), "ikinci").unwrap();
        k.kaldir("benim").unwrap();
        assert_eq!(yedekler(&o).len(), 2);
    }

    #[test]
    fn kaldir_kapali_kayitta_koktaki_yabanci_klasor_yedeklenir() {
        // Kayıt kapalıyken kullanıcı aynı adla yeni bir klasör yaratmış: o klasör bizim değil.
        let o = ortam();
        let s = Sahte::yeni("v1");
        let k = kurucu(&o, &s);
        k.kur(&iki_dosya(SHA1)).unwrap();
        k.kapat("pdf").unwrap();
        fs::create_dir_all(o.kok.join("pdf")).unwrap();
        fs::write(o.kok.join("pdf").join("SKILL.md"), "kullanıcının").unwrap();
        k.kaldir("pdf").unwrap();
        let y = yedekler(&o);
        assert_eq!(y.len(), 1);
        assert_eq!(oku(&k.yedek_klasoru().join(&y[0]).join("SKILL.md")), "kullanıcının");
        assert!(!o.veri.join("kapali").join("claude").join("pdf").exists());
        assert!(o.depo.yukle().unwrap().is_empty());
    }

    #[test]
    fn eszamanli_kurulum_kayit_kaybetmez() {
        // Arayüz iki Kur'a art arda basarsa komutlar paralel çalışır; kayıtlar kaybolmamalı.
        let o = ortam();
        let s = Sahte::yeni("v1");
        std::thread::scope(|sc| {
            for n in 0..8 {
                let (o, s) = (&o, &s);
                sc.spawn(move || {
                    let mut i = iki_dosya(SHA1);
                    i.skill_id = format!("s{n}");
                    kurucu(o, s).kur(&i).unwrap();
                });
            }
        });
        let adlar: Vec<_> = o.depo.yukle().unwrap().into_iter().map(|k| k.skill_id).collect();
        assert_eq!(adlar.len(), 8, "{adlar:?}");
        assert!(kurucu(&o, &s).elle_eklenenler().unwrap().is_empty());
    }

    #[test]
    fn kayit_ile_disk_ayrisinca_kurtarilabilir() {
        // Kullanıcı kurulu klasörü elle sildi: kayıt `Etkin` ama klasör yok.
        let o = ortam();
        let s = Sahte::yeni("v1");
        let k = kurucu(&o, &s);
        k.kur(&iki_dosya(SHA1)).unwrap();
        fs::remove_dir_all(o.kok.join("pdf")).unwrap();
        assert!(matches!(k.kapat("pdf"), Err(Hata::Gecersiz(_))));
        assert_eq!(o.depo.yukle().unwrap()[0].durum, KayitDurumu::Etkin, "başarısız kapatma kaydı bozmamalı");
        // Güncelle yeniden kurar.
        k.kur(&iki_dosya(SHA2)).unwrap();
        assert_eq!(oku(&o.kok.join("pdf").join("SKILL.md")), "v1:SKILL.md");
        fs::remove_dir_all(o.kok.join("pdf")).unwrap();
        // Kaldır yalnız kaydı siler.
        k.kaldir("pdf").unwrap();
        assert!(o.depo.yukle().unwrap().is_empty());

        // Kayıt `Kapali` ama kapalı kopya yok.
        k.kur(&iki_dosya(SHA1)).unwrap();
        k.kapat("pdf").unwrap();
        fs::remove_dir_all(o.veri.join("kapali").join("claude").join("pdf")).unwrap();
        assert!(matches!(k.ac("pdf"), Err(Hata::Gecersiz(_))));
        k.kaldir("pdf").unwrap();
        assert!(o.depo.yukle().unwrap().is_empty());
        assert!(yedekler(&o).is_empty());
    }

    #[test]
    fn toplam_boyut_siniri() {
        let mut t = 0;
        toplama_ekle(&mut t, 6, 10).unwrap();
        toplama_ekle(&mut t, 4, 10).unwrap();
        assert!(matches!(toplama_ekle(&mut t, 1, 10), Err(Hata::Gecersiz(_))));
    }

    #[test]
    fn gecici_ad_deseni() {
        assert_eq!(gecici_desen("pdf-123-45-6"), Some(123));
        assert_eq!(gecici_desen("pdf-x-1-123-45-6-eski"), Some(123));
        assert_eq!(gecici_desen("pdf-123-45-6-silinen"), Some(123));
        assert_eq!(gecici_desen("pdf-9-1-2-123-45-6-silinecek"), Some(123));
        assert_eq!(gecici_desen("pdf-123-45-6-kopya"), Some(123));
        for kotu in [
            "pdf", "benim", "pdf-123-45", "pdf-12a-45-6", "-123-45-6", "Pdf-1-2-3", "pdf-1-2-3-baska",
            ".pdf-1-2-3", "pdf-1-2-3-",
        ] {
            assert_eq!(gecici_desen(kotu), None, "{kotu:?}");
        }
        assert_eq!(zip_desen(".pdf-123-45-6.zip.tmp"), Some(123));
        assert_eq!(zip_desen("pdf.zip"), None);
        assert_eq!(zip_desen(".pdf.zip.tmp"), None);
    }

    #[test]
    fn artiklari_temizle_yalniz_eski_uygulama_artiklarini_siler() {
        let o = ortam();
        let s = Sahte::yeni("v1");
        let k = kurucu(&o, &s);
        k.kur(&iki_dosya(SHA1)).unwrap();
        let eski = "pdf-1000-1-0"; // 1970'te oluşturulmuş gibi
        let gecici = o.veri.join("gecici");
        let yan_kok = o.kok.join(YAN_KLASOR);
        let kapali_yan = o.veri.join("kapali").join("claude").join(YAN_KLASOR);
        for d in [
            gecici.join(eski),
            gecici.join(format!("{eski}-eski")),
            gecici.join(YAN_KLASOR).join(format!("{eski}-silinecek")),
            yan_kok.join(format!("{eski}-silinecek")),
            kapali_yan.join(format!("{eski}-kopya")),
        ] {
            fs::create_dir_all(&d).unwrap();
            fs::write(d.join("SKILL.md"), "artık").unwrap();
        }
        fs::create_dir_all(o.veri.join("zip")).unwrap();
        fs::write(o.veri.join("zip").join(format!(".{eski}.zip.tmp")), "x").unwrap();
        fs::write(o.veri.join("zip").join("pdf.zip"), "zip").unwrap();
        // Desene uymayanlar ve yeni oluşturulanlar (başka bir işlem sürüyor olabilir) kalır.
        let yeni = format!("pdf-{}", benzersiz());
        fs::create_dir_all(gecici.join(&yeni)).unwrap();
        fs::create_dir_all(gecici.join("benim")).unwrap();
        fs::create_dir_all(o.veri.join("yedek").join("claude").join(eski)).unwrap();

        let n = k.artiklari_temizle().unwrap();
        assert_eq!(n, 6);
        assert!(!gecici.join(eski).exists());
        assert!(!gecici.join(format!("{eski}-eski")).exists());
        assert!(!gecici.join(YAN_KLASOR).exists(), "boş kalan yan klasör de kalkar");
        assert!(!yan_kok.exists());
        assert!(!kapali_yan.exists());
        assert!(!o.veri.join("zip").join(format!(".{eski}.zip.tmp")).exists());
        assert!(o.veri.join("zip").join("pdf.zip").exists());
        assert!(gecici.join(&yeni).exists());
        assert!(gecici.join("benim").exists());
        assert!(o.veri.join("yedek").join("claude").join(eski).exists(), "yedeklere dokunulmaz");
        assert_eq!(oku(&o.kok.join("pdf").join("SKILL.md")), "v1:SKILL.md");
        // Hiçbir klasör yokken de hata vermez.
        let o2 = ortam();
        assert_eq!(kurucu(&o2, &s).artiklari_temizle().unwrap(), 0);
    }

    #[cfg(windows)]
    #[test]
    fn artiklari_temizle_baglantinin_icine_girmez() {
        let o = ortam();
        let d = disari(&o);
        let s = Sahte::yeni("v1");
        let k = kurucu(&o, &s);
        fs::create_dir_all(o.veri.join("gecici")).unwrap();
        // Kenara alınmış bir bağlantı (kullanıcının junction'ı) desene uyuyor.
        junction(&o.veri.join("gecici").join("pdf-1000-1-0-eski"), &d);
        // Yan klasörün kendisi dışarıyı gösteren bir bağlantı.
        fs::create_dir_all(&o.kok).unwrap();
        let d2 = o.t.path().join("disari2");
        fs::create_dir_all(d2.join("pdf-1000-1-0-silinecek")).unwrap();
        junction(&o.kok.join(YAN_KLASOR), &d2);
        k.artiklari_temizle().unwrap();
        assert!(fs::symlink_metadata(o.veri.join("gecici").join("pdf-1000-1-0-eski")).is_err());
        assert_eq!(oku(&d.join("SKILL.md")), "dokunulmamalı");
        assert!(d2.join("pdf-1000-1-0-silinecek").exists());
        assert!(baglanti_mi(&o.kok.join(YAN_KLASOR)));
    }

    #[test]
    fn kopyala_tasi_artiklari_koke_gorunur_birakmaz() {
        // Farklı sürücü yedeğinin kopya/çöp adları skill klasörü düzeyinde görünmemeli.
        let t = tempfile::tempdir().unwrap();
        let kaynak = t.path().join("a").join("pdf");
        fs::create_dir_all(&kaynak).unwrap();
        fs::write(kaynak.join("SKILL.md"), "s").unwrap();
        let hedef_kok = t.path().join("b");
        fs::create_dir_all(&hedef_kok).unwrap();
        #[cfg(windows)]
        {
            // Kaynak kenara alınamazsa (kilitli dosya) hedefte iz kalmamalı.
            use std::os::windows::fs::OpenOptionsExt;
            let kilit = fs::OpenOptions::new().read(true).share_mode(0).open(kaynak.join("SKILL.md"));
            // share_mode(0) ile açılan dosya kopyalama için de okunamaz; bu da başarısız taşıma sayılır.
            let kilit = kilit.unwrap();
            assert!(kopyala_tasi(&kaynak, &hedef_kok.join("pdf")).is_err());
            drop(kilit);
            assert!(bos_mu(&hedef_kok), "başarısız taşıma hedefte iz bırakmamalı");
            assert_eq!(oku(&kaynak.join("SKILL.md")), "s");
        }
        kopyala_tasi(&kaynak, &hedef_kok.join("pdf")).unwrap();
        let adlar: Vec<_> = fs::read_dir(&hedef_kok).unwrap().map(|e| e.unwrap().file_name()).collect();
        assert_eq!(adlar, vec!["pdf"]);
        assert!(bos_mu(&t.path().join("a")));
    }
}
