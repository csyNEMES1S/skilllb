//! Arayüzün çağırdığı Tauri komutları. Hepsi `async`; asıl iş `spawn_blocking` içinde yapılır.
//! Argüman adları snake_case'tir (`skill_id`, `istek`, `hedef`...), dönüşler `Result<T, HataYaniti>`.

use crate::araclar::{AracBilgisi, Hedef, Ortam, hedef_koku, klasor_secimi_uyarisi, tespit_et};
use crate::ayarlar::{Ayarlar, Yasaklar, ayar_kaydet, ayar_yukle, gecersiz_yollari_at, ozel_yollari_dogrula};
use crate::hata::{Hata, HataYaniti};
use crate::indirici::HttpIndirici;
use crate::katalog::{KatalogSonucu, istek_katalogda, katalog_getir, onbellek_oku};
use crate::kayit::{KayitDeposu, KurulumKaydi};
use crate::kurulum::{
    ElleEklenmis, KayitYaniti, KurIstegi, Kurucu, klasor_durumlari, rehberli_kaydet, rehberli_sil, yedek_ana_klasoru, zip_hazirla,
};
use crate::yol::{gercek_alt_yol, icinde_mi};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use tauri::{AppHandle, Manager};

/// Uygulama boyunca yaşayan indiriciler (HTTP istemcileri yeniden kullanılır).
pub struct Indiriciler {
    pub ham: HttpIndirici,
    pub katalog: HttpIndirici,
}

impl Indiriciler {
    pub fn yeni() -> Self {
        Indiriciler { ham: HttpIndirici::ham(), katalog: HttpIndirici::katalog() }
    }
}

/// `katalog_yukle`nin arayüze en son verdiği katalog (kurulum istekleri bununla doğrulanır).
#[derive(Default)]
pub struct SonKatalog(pub Mutex<Option<String>>);

/// Arayüzden gelen kurulum/zip isteği, arayüzün gösterdiği katalogdaki kayıtla birebir aynı
/// olmalı. Bellekte katalog yoksa (ör. arayüz yeniden yüklendi) `veri/katalog.json` kullanılır;
/// o dosyayı yalnız `katalog_getir` sabit `KATALOG_URL`den yazar.
fn katalogla_dogrula(app: &AppHandle, veri: &Path, i: &KurIstegi) -> Result<(), Hata> {
    let bellek = app.state::<SonKatalog>().0.lock().unwrap_or_else(|e| e.into_inner()).clone();
    let json = bellek.or_else(|| onbellek_oku(veri)).ok_or_else(|| {
        Hata::Gecersiz(format!("{} için katalog yüklenmemiş. Kataloğu yenileyip tekrar dene.", i.skill_id))
    })?;
    istek_katalogda(&json, i)
}

/// `app_data_dir` (yoksa oluşturulur).
pub fn veri_klasoru(app: &AppHandle) -> Result<PathBuf, Hata> {
    let v = app.path().app_data_dir().map_err(|e| Hata::Io(format!("uygulama veri klasörü bulunamadı: {e}")))?;
    if !v.is_absolute() {
        return Err(Hata::IzinsizYol(v.display().to_string()));
    }
    std::fs::create_dir_all(&v)?;
    Ok(v)
}

fn depo(veri: &Path) -> KayitDeposu {
    KayitDeposu::yeni(veri.join("kayitlar.json"))
}

/// Ayarlar; elle bozulmuş özel yollar atılmış olarak.
fn ayarlar(veri: &Path) -> Ayarlar {
    let mut a = ayar_yukle(veri);
    gecersiz_yollari_at(&mut a, &Yasaklar::sistem());
    a
}

fn araclar(veri: &Path) -> Vec<AracBilgisi> {
    tespit_et(&Ortam::sistem(), &ayarlar(veri).ozel_yollar)
}

/// Bulunan araçların skill kökleri (tekrarsız, yalnız mutlak).
pub fn bulunan_kokler(l: &[AracBilgisi]) -> Vec<(Hedef, PathBuf)> {
    let mut v: Vec<(Hedef, PathBuf)> = Vec::new();
    for h in [Hedef::Claude, Hedef::Antigravity] {
        if let Ok(k) = hedef_koku(h, l) {
            if !v.iter().any(|(_, x)| x == &k) {
                v.push((h, k));
            }
        }
    }
    v
}

/// `f`'yi engelleyen iş parçacığında çalıştırır; hatayı arayüz biçimine çevirir.
async fn arka<T, F>(f: F) -> Result<T, HataYaniti>
where
    T: Send + 'static,
    F: FnOnce() -> Result<T, Hata> + Send + 'static,
{
    match tauri::async_runtime::spawn_blocking(f).await {
        Ok(r) => r.map_err(HataYaniti::from),
        Err(e) => Err(Hata::Io(format!("işlem yarıda kaldı: {e}")).into()),
    }
}

/// Hedef için `Kurucu` kurup `f`'yi çalıştırır.
fn kurucu_ile<T>(app: &AppHandle, hedef: Hedef, f: impl FnOnce(&Kurucu) -> Result<T, Hata>) -> Result<T, Hata> {
    let veri = veri_klasoru(app)?;
    let kok = hedef_koku(hedef, &araclar(&veri))?;
    let d = depo(&veri);
    let ind = app.state::<Indiriciler>();
    let k = Kurucu { kok, veri, hedef, indirici: &ind.ham, depo: &d };
    f(&k)
}

#[tauri::command(rename_all = "snake_case")]
pub async fn araclari_bul(app: AppHandle) -> Result<Vec<AracBilgisi>, HataYaniti> {
    arka(move || Ok(araclar(&veri_klasoru(&app)?))).await
}

#[tauri::command(rename_all = "snake_case")]
pub async fn katalog_yukle(app: AppHandle) -> Result<KatalogSonucu, HataYaniti> {
    arka(move || {
        let veri = veri_klasoru(&app)?;
        let s = katalog_getir(&veri, &app.state::<Indiriciler>().katalog)?;
        *app.state::<SonKatalog>().0.lock().unwrap_or_else(|e| e.into_inner()) = Some(s.json.clone());
        Ok(s)
    })
    .await
}

#[tauri::command(rename_all = "snake_case")]
pub async fn ayarlari_al(app: AppHandle) -> Result<Ayarlar, HataYaniti> {
    arka(move || Ok(ayarlar(&veri_klasoru(&app)?))).await
}

#[tauri::command(rename_all = "snake_case")]
pub async fn ayarlari_kaydet(app: AppHandle, ayarlar: Ayarlar) -> Result<(), HataYaniti> {
    arka(move || {
        ozel_yollari_dogrula(&ayarlar, &Yasaklar::sistem())?;
        ayar_kaydet(&veri_klasoru(&app)?, &ayarlar)
    })
    .await
}

/// Kayıtlar ve her birinin klasörünün yerinde olup olmadığı (`klasor_var`).
#[tauri::command(rename_all = "snake_case")]
pub async fn kayitlari_al(app: AppHandle) -> Result<Vec<KayitYaniti>, HataYaniti> {
    arka(move || {
        let veri = veri_klasoru(&app)?;
        let kayitlar = depo(&veri).yukle()?;
        Ok(klasor_durumlari(kayitlar, &bulunan_kokler(&araclar(&veri)), &veri))
    })
    .await
}

#[tauri::command(rename_all = "snake_case")]
pub async fn skill_kur(app: AppHandle, hedef: Hedef, istek: KurIstegi) -> Result<KurulumKaydi, HataYaniti> {
    arka(move || {
        kurucu_ile(&app, hedef, |k| {
            katalogla_dogrula(&app, &k.veri, &istek)?;
            k.kur(&istek)
        })
    })
    .await
}

#[tauri::command(rename_all = "snake_case")]
pub async fn skill_kaldir(app: AppHandle, hedef: Hedef, skill_id: String) -> Result<(), HataYaniti> {
    arka(move || kurucu_ile(&app, hedef, |k| k.kaldir(&skill_id))).await
}

#[tauri::command(rename_all = "snake_case")]
pub async fn skill_kapat(app: AppHandle, hedef: Hedef, skill_id: String) -> Result<(), HataYaniti> {
    arka(move || kurucu_ile(&app, hedef, |k| k.kapat(&skill_id))).await
}

#[tauri::command(rename_all = "snake_case")]
pub async fn skill_ac(app: AppHandle, hedef: Hedef, skill_id: String) -> Result<(), HataYaniti> {
    arka(move || kurucu_ile(&app, hedef, |k| k.ac(&skill_id))).await
}

#[tauri::command(rename_all = "snake_case")]
pub async fn elle_eklenenler(app: AppHandle, hedef: Hedef) -> Result<Vec<ElleEklenmis>, HataYaniti> {
    arka(move || kurucu_ile(&app, hedef, |k| k.elle_eklenenler())).await
}

/// Claude Desktop sohbet tarafına yüklenecek zip'i hazırlar; zip'in tam yolunu döndürür.
#[tauri::command(rename_all = "snake_case")]
pub async fn rehber_zip(app: AppHandle, istek: KurIstegi) -> Result<String, HataYaniti> {
    arka(move || {
        let veri = veri_klasoru(&app)?;
        katalogla_dogrula(&app, &veri, &istek)?;
        let yol = zip_hazirla(&veri, &istek, &app.state::<Indiriciler>().ham)?;
        Ok(yol.display().to_string())
    })
    .await
}

#[tauri::command(rename_all = "snake_case")]
pub async fn rehberli_onayla(app: AppHandle, skill_id: String, sha: String) -> Result<KurulumKaydi, HataYaniti> {
    arka(move || rehberli_kaydet(&depo(&veri_klasoru(&app)?), &skill_id, &sha)).await
}

#[tauri::command(rename_all = "snake_case")]
pub async fn rehberli_kaldir(app: AppHandle, skill_id: String) -> Result<(), HataYaniti> {
    arka(move || rehberli_sil(&depo(&veri_klasoru(&app)?), &skill_id)).await
}

#[tauri::command(rename_all = "snake_case")]
pub async fn klasor_uyarisi(yol: PathBuf) -> Result<Option<String>, HataYaniti> {
    arka(move || Ok(klasor_secimi_uyarisi(&yol, &Ortam::sistem()))).await
}

/// `yol` izinli köklerden birinin (bulunan skill kökleri ya da veri klasörü) altında
/// olmalı ve gerçek yolu da orada kalmalı (`gercek_alt_yol`); dönen gerçek yol.
pub fn izinli_gercek_yol(yol: &Path, kokler: &[PathBuf]) -> Result<PathBuf, Hata> {
    let kok = kokler
        .iter()
        .find(|k| icinde_mi(k, yol))
        .ok_or_else(|| Hata::IzinsizYol(yol.display().to_string()))?;
    let gercek = gercek_alt_yol(kok, yol)?;
    if !gercek.exists() {
        return Err(Hata::Io(format!("{} bulunamadı", yol.display())));
    }
    Ok(gercek)
}

fn goster(yol: &Path) -> Result<(), Hata> {
    tauri_plugin_opener::reveal_item_in_dir(yol).map_err(|e| Hata::Io(format!("klasör açılamadı: {e}")))
}

#[tauri::command(rename_all = "snake_case")]
pub async fn klasorde_goster(app: AppHandle, yol: PathBuf) -> Result<(), HataYaniti> {
    arka(move || {
        let veri = veri_klasoru(&app)?;
        let mut kokler: Vec<PathBuf> = bulunan_kokler(&araclar(&veri)).into_iter().map(|(_, k)| k).collect();
        kokler.push(veri);
        goster(&izinli_gercek_yol(&yol, &kokler)?)
    })
    .await
}

/// `veri/yedek` klasörünü (yoksa oluşturur) Dosya Gezgini'nde gösterir.
#[tauri::command(rename_all = "snake_case")]
pub async fn yedek_klasorunu_ac(app: AppHandle) -> Result<(), HataYaniti> {
    arka(move || {
        let veri = veri_klasoru(&app)?;
        let yedek = yedek_ana_klasoru(&veri);
        let gercek = gercek_alt_yol(&veri, &yedek)?;
        std::fs::create_dir_all(&gercek)?;
        goster(&gercek)
    })
    .await
}

/// Açılışta bir kez: bulunan her tek-tık hedefinde yarım kalmış işlerin artıklarını temizler.
/// Hatalar yalnız log'a yazılır.
pub fn acilis_temizligi(app: &AppHandle) {
    let app = app.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let veri = match veri_klasoru(&app) {
            Ok(v) => v,
            Err(e) => return eprintln!("artık temizliği yapılamadı: {e}"),
        };
        let d = depo(&veri);
        let ind = app.state::<Indiriciler>();
        for (hedef, kok) in bulunan_kokler(&araclar(&veri)) {
            let k = Kurucu { kok, veri: veri.clone(), hedef, indirici: &ind.ham, depo: &d };
            match k.artiklari_temizle() {
                Ok(0) => {}
                Ok(n) => eprintln!("{hedef:?}: {n} artık temizlendi"),
                Err(e) => eprintln!("{hedef:?} artık temizliği başarısız: {e}"),
            }
        }
    });
}

#[cfg(test)]
mod testler {
    use super::*;
    use crate::araclar::AracBilgisi;
    use std::fs;

    fn arac(h: Hedef, bulundu: bool, k: &Path) -> AracBilgisi {
        AracBilgisi { ad: "x".into(), hedef: h, bulundu, skill_klasoru: Some(k.into()), not: None }
    }

    #[test]
    fn bulunan_kokler_tekrarsiz() {
        let t = tempfile::tempdir().unwrap();
        let c = t.path().join("c");
        let a = t.path().join("a");
        let l = vec![
            arac(Hedef::Claude, true, &c),
            arac(Hedef::Claude, true, &c),
            arac(Hedef::Antigravity, false, &a),
            AracBilgisi { ad: "s".into(), hedef: Hedef::ClaudeSohbet, bulundu: true, skill_klasoru: None, not: None },
        ];
        assert_eq!(bulunan_kokler(&l), vec![(Hedef::Claude, c)]);
    }

    #[test]
    fn klasorde_goster_izinli_yollar() {
        let t = tempfile::tempdir().unwrap();
        let kok = t.path().join("Ayşe Ç").join("skills");
        let veri = t.path().join("veri");
        fs::create_dir_all(kok.join("pdf")).unwrap();
        fs::create_dir_all(veri.join("yedek")).unwrap();
        fs::create_dir_all(t.path().join("dis")).unwrap();
        let kokler = vec![kok.clone(), veri.clone()];
        assert!(izinli_gercek_yol(&kok.join("pdf"), &kokler).is_ok());
        assert!(izinli_gercek_yol(&veri.join("yedek"), &kokler).is_ok());
        for kotu in [t.path().join("dis"), kok.clone(), kok.join("..").join("..").join("dis"), PathBuf::from("pdf")] {
            assert!(matches!(izinli_gercek_yol(&kotu, &kokler), Err(Hata::IzinsizYol(_))), "{kotu:?}");
        }
        assert!(matches!(izinli_gercek_yol(&kok.join("yok"), &kokler), Err(Hata::Io(_))));
    }

    #[cfg(windows)]
    #[test]
    fn klasorde_goster_baglanti_reddedilir() {
        let t = tempfile::tempdir().unwrap();
        let kok = t.path().join("skills");
        let dis = t.path().join("dis");
        fs::create_dir_all(&kok).unwrap();
        fs::create_dir_all(&dis).unwrap();
        let bag = kok.join("bag");
        let ok = std::process::Command::new("cmd")
            .args(["/C", "mklink", "/J"])
            .arg(&bag)
            .arg(&dis)
            .output()
            .map(|o| o.status.success())
            .unwrap_or(false);
        if !ok {
            eprintln!("junction oluşturulamadı, test atlandı");
            return;
        }
        assert!(matches!(izinli_gercek_yol(&bag, &[kok]), Err(Hata::IzinsizYol(_))));
    }
}
