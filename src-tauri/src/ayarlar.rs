//! Uygulama ayarları: `<app_data>/ayarlar.json`.

use crate::araclar::Hedef;
use crate::hata::Hata;
use crate::kayit::atomik_yaz;
use crate::yol::icinde_mi;
use serde::{Deserialize, Deserializer, Serialize};
use std::collections::HashMap;
use std::path::{Component, Path, PathBuf};

#[derive(Serialize, Deserialize, Default, Debug, Clone, PartialEq)]
#[serde(default)]
pub struct Ayarlar {
    pub secili_hedefler: Vec<Hedef>,
    pub ozel_yollar: HashMap<Hedef, PathBuf>,
    pub hepsine_kur: bool,
    pub ilk_acilis_bitti: bool,
    /// Arayüz dili: yalnız "tr" ya da "en". Bilinmeyen değer okunurken atılır (None = tarayıcı dili).
    #[serde(deserialize_with = "dil_oku")]
    pub dil: Option<String>,
}

/// Arayüzün bildiği diller (`src/i18n/diller.ts › DILLER`).
pub const DILLER: [&str; 2] = ["tr", "en"];

/// `dil` alanı: metin değilse ya da bilinen bir dil değilse None (ayar dosyasının geri kalanı bozulmasın).
fn dil_oku<'de, D: Deserializer<'de>>(d: D) -> Result<Option<String>, D::Error> {
    let v = Option::<serde_json::Value>::deserialize(d)?;
    Ok(v.and_then(|v| v.as_str().map(str::to_owned)).filter(|s| DILLER.contains(&s.as_str())))
}

fn ayar_yolu(veri: &Path) -> PathBuf {
    veri.join("ayarlar.json")
}

/// Dosya yoksa ya da okunamıyorsa varsayılan ayarlar. Bilinmeyen alanlar yok sayılır.
pub fn ayar_yukle(veri: &Path) -> Ayarlar {
    let Ok(v) = std::fs::read(ayar_yolu(veri)) else { return Ayarlar::default() };
    serde_json::from_slice(&v).unwrap_or_else(|e| {
        eprintln!("ayarlar okunamadı, varsayılanlar kullanılıyor: {e}");
        Ayarlar::default()
    })
}

pub fn ayar_kaydet(veri: &Path, a: &Ayarlar) -> Result<(), Hata> {
    let json = serde_json::to_vec_pretty(a).map_err(|e| Hata::Io(e.to_string()))?;
    atomik_yaz(&ayar_yolu(veri), &json)
}

/// Özel skill klasörü olarak seçilemeyecek yerler.
pub struct Yasaklar {
    /// Ev klasörünün kendisi (altı serbest).
    pub ev: Option<PathBuf>,
    /// Kendisi ve altı yasak olan klasörler (`%SystemRoot%`, `%ProgramFiles%`...).
    pub sistem: Vec<PathBuf>,
}

impl Yasaklar {
    pub fn sistem() -> Self {
        let ortam = |ad: &str| std::env::var_os(ad).map(PathBuf::from).filter(|p| p.is_absolute());
        let mut sistem: Vec<PathBuf> = ["SystemRoot", "windir", "ProgramFiles", "ProgramFiles(x86)", "ProgramW6432"]
            .iter()
            .filter_map(|a| ortam(a))
            .collect();
        if sistem.is_empty() {
            sistem.push(PathBuf::from(r"C:\Windows"));
            sistem.push(PathBuf::from(r"C:\Program Files"));
        }
        Yasaklar { ev: ortam("USERPROFILE"), sistem }
    }
}

/// İki mutlak yol aynı klasörü mü gösteriyor (sözcüksel, büyük/küçük harf duyarsız)?
fn ayni_yol(a: &Path, b: &Path) -> bool {
    icinde_mi(a, &b.join("x")) && icinde_mi(b, &a.join("x"))
}

/// Sürücü kökü (`C:\`) ya da paylaşım kökü (`\\sunucu\pay\`) mü?
fn kok_mu(p: &Path) -> bool {
    p.components().all(|c| matches!(c, Component::Prefix(_) | Component::RootDir | Component::CurDir))
}

fn yol_dogrula(h: Hedef, p: &Path, y: &Yasaklar) -> Result<(), Hata> {
    let red = |neden: &str| {
        Hata::Gecersiz(format!("{} klasörü kullanılamaz ({}). Başka bir klasör seç.", p.display(), neden))
    };
    if h == Hedef::ClaudeSohbet {
        return Err(Hata::Gecersiz(
            "Claude Desktop sohbet tarafı için klasör seçilemez. Rehberli kurulumu kullan.".into(),
        ));
    }
    if !p.is_absolute() || p.components().any(|c| c == Component::ParentDir) {
        return Err(red("tam bir klasör yolu olmalı"));
    }
    if !std::fs::metadata(p).map(|m| m.is_dir()).unwrap_or(false) {
        return Err(red("böyle bir klasör yok"));
    }
    // Bağlantılar yanıltmasın: hem yazılan yol hem gerçek yol denetlenir.
    let gercek = std::fs::canonicalize(p)?;
    for aday in [p, gercek.as_path()] {
        if kok_mu(aday) {
            return Err(red("sürücü kökü seçilemez"));
        }
        if y.ev.as_deref().is_some_and(|ev| ayni_yol(ev, aday)) {
            return Err(red("ev klasörünün kendisi seçilemez, içinde bir klasör seç"));
        }
        for s in &y.sistem {
            let gs = std::fs::canonicalize(s).ok();
            for k in std::iter::once(s.as_path()).chain(gs.as_deref()) {
                if ayni_yol(k, aday) || icinde_mi(k, aday) {
                    return Err(red("Windows ya da program klasörlerine yazılamaz"));
                }
            }
        }
    }
    Ok(())
}

/// `ozel_yollar`daki her yol mutlak ve var olan bir klasör olmalı; sürücü kökü, ev
/// klasörünün kendisi, `%SystemRoot%` ve `%ProgramFiles%` (ve altları) reddedilir.
pub fn ozel_yollari_dogrula(a: &Ayarlar, y: &Yasaklar) -> Result<(), Hata> {
    let mut yollar: Vec<_> = a.ozel_yollar.iter().collect();
    yollar.sort_by_key(|(h, _)| format!("{h:?}"));
    for (h, p) in yollar {
        yol_dogrula(*h, p, y)?;
    }
    Ok(())
}

/// Geçersiz özel yolları atar (elle düzenlenmiş ayar dosyasına karşı); atılanları log'a yazar.
pub fn gecersiz_yollari_at(a: &mut Ayarlar, y: &Yasaklar) {
    a.ozel_yollar.retain(|h, p| match yol_dogrula(*h, p, y) {
        Ok(()) => true,
        Err(e) => {
            eprintln!("ayardaki özel yol yok sayıldı: {e}");
            false
        }
    });
}

#[cfg(test)]
mod testler {
    use super::*;
    use std::fs;

    #[test]
    fn ayar_varsayilan_ve_gidis_donus() {
        let t = tempfile::tempdir().unwrap();
        let v = t.path().join("Ayşe Ç");
        assert_eq!(ayar_yukle(&v), Ayarlar::default());
        let mut a = Ayarlar {
            secili_hedefler: vec![Hedef::Claude, Hedef::Antigravity],
            hepsine_kur: true,
            ilk_acilis_bitti: true,
            ..Default::default()
        };
        a.ozel_yollar.insert(Hedef::Antigravity, PathBuf::from(r"D:\ağ\skills"));
        ayar_kaydet(&v, &a).unwrap();
        assert_eq!(ayar_yukle(&v), a);
        let json: serde_json::Value = serde_json::from_slice(&fs::read(v.join("ayarlar.json")).unwrap()).unwrap();
        assert_eq!(json["secili_hedefler"], serde_json::json!(["claude", "antigravity"]));
        assert_eq!(json["ozel_yollar"]["antigravity"], r"D:\ağ\skills");
        assert_eq!(json["hepsine_kur"], true);
        assert_eq!(json["ilk_acilis_bitti"], true);
    }

    #[test]
    fn ayar_dil_dogrulanir() {
        let t = tempfile::tempdir().unwrap();
        let v = t.path();
        for (json, beklenen) in [
            (r#"{"dil":"en","hepsine_kur":true}"#, Some("en")),
            (r#"{"dil":"tr"}"#, Some("tr")),
            (r#"{"dil":"de","hepsine_kur":true}"#, None),
            (r#"{"dil":"../x"}"#, None),
            (r#"{"dil":5,"hepsine_kur":true}"#, None),
            (r#"{"dil":null}"#, None),
            (r#"{}"#, None),
        ] {
            fs::write(v.join("ayarlar.json"), json).unwrap();
            assert_eq!(ayar_yukle(v).dil.as_deref(), beklenen, "{json}");
        }
        // Bilinmeyen dil dosyanın geri kalanını bozmaz.
        fs::write(v.join("ayarlar.json"), r#"{"dil":"de","hepsine_kur":true}"#).unwrap();
        assert!(ayar_yukle(v).hepsine_kur);
        // Arayüzden gelen istek de aynı kuralla okunur.
        let a: Ayarlar = serde_json::from_str(r#"{"dil":"fr","ilk_acilis_bitti":true}"#).unwrap();
        assert_eq!(a.dil, None);
        assert!(a.ilk_acilis_bitti);
        let a = Ayarlar { dil: Some("en".into()), ..Default::default() };
        ayar_kaydet(v, &a).unwrap();
        assert_eq!(ayar_yukle(v).dil.as_deref(), Some("en"));
    }

    #[test]
    fn ayar_eksik_bilinmeyen_ve_bozuk() {
        let t = tempfile::tempdir().unwrap();
        let v = t.path();
        fs::write(v.join("ayarlar.json"), r#"{"hepsine_kur":true,"yeni_alan":5}"#).unwrap();
        let a = ayar_yukle(v);
        assert!(a.hepsine_kur && !a.ilk_acilis_bitti && a.secili_hedefler.is_empty());
        fs::write(v.join("ayarlar.json"), "{bozuk").unwrap();
        assert_eq!(ayar_yukle(v), Ayarlar::default());
    }

    fn yasaklar(t: &Path) -> Yasaklar {
        Yasaklar { ev: Some(t.join("ev")), sistem: vec![t.join("Windows"), t.join("Program Files")] }
    }

    fn tek(h: Hedef, p: PathBuf) -> Ayarlar {
        let mut a = Ayarlar::default();
        a.ozel_yollar.insert(h, p);
        a
    }

    #[test]
    fn ozel_yol_gecerli() {
        let t = tempfile::tempdir().unwrap();
        let y = yasaklar(t.path());
        let iyi = t.path().join("ev").join("Ayşe Ç").join("skills");
        fs::create_dir_all(&iyi).unwrap();
        assert!(ozel_yollari_dogrula(&tek(Hedef::Claude, iyi.clone()), &y).is_ok());
        assert!(ozel_yollari_dogrula(&tek(Hedef::Antigravity, iyi), &y).is_ok());
        assert!(ozel_yollari_dogrula(&Ayarlar::default(), &y).is_ok());
    }

    #[test]
    fn ozel_yol_reddedilir() {
        let t = tempfile::tempdir().unwrap();
        let y = yasaklar(t.path());
        fs::create_dir_all(t.path().join("ev")).unwrap();
        fs::create_dir_all(t.path().join("Windows").join("System32")).unwrap();
        fs::create_dir_all(t.path().join("Program Files").join("x")).unwrap();
        fs::write(t.path().join("dosya.txt"), "x").unwrap();
        let kotuler = [
            (Hedef::Claude, PathBuf::from(r"goreli\skills"), "tam bir klasör"),
            (Hedef::Claude, t.path().join("yok"), "böyle bir klasör yok"),
            (Hedef::Claude, t.path().join("dosya.txt"), "böyle bir klasör yok"),
            (Hedef::Claude, t.path().join("ev"), "ev klasörünün"),
            (Hedef::Claude, t.path().join("EV"), "ev klasörünün"),
            (Hedef::Claude, t.path().join("Windows"), "Windows"),
            (Hedef::Claude, t.path().join("windows").join("System32"), "Windows"),
            (Hedef::Antigravity, t.path().join("Program Files").join("x"), "Windows"),
            (Hedef::Claude, t.path().join("ev").join("..").join("ev"), "tam bir klasör"),
            (Hedef::ClaudeSohbet, t.path().join("ev"), "Rehberli"),
        ];
        for (h, p, parca) in kotuler {
            let e = ozel_yollari_dogrula(&tek(h, p.clone()), &y).unwrap_err();
            assert!(matches!(&e, Hata::Gecersiz(m) if m.contains(parca)), "{p:?}: {e:?}");
        }
    }

    #[cfg(windows)]
    #[test]
    fn ozel_yol_surucu_koku_ve_sistem() {
        let y = Yasaklar::sistem();
        let surucu = PathBuf::from(std::env::var("SystemDrive").unwrap_or("C:".into()) + r"\");
        let e = ozel_yollari_dogrula(&tek(Hedef::Claude, surucu), &y).unwrap_err();
        assert!(e.to_string().contains("sürücü kökü"), "{e}");
        let win = PathBuf::from(std::env::var("SystemRoot").unwrap());
        for p in [win.clone(), win.join("System32")] {
            let e = ozel_yollari_dogrula(&tek(Hedef::Claude, p), &y).unwrap_err();
            assert!(e.to_string().contains("Windows ya da program"), "{e}");
        }
        let pf = PathBuf::from(std::env::var("ProgramFiles").unwrap());
        assert!(ozel_yollari_dogrula(&tek(Hedef::Claude, pf), &y).is_err());
        let ev = PathBuf::from(std::env::var("USERPROFILE").unwrap());
        let e = ozel_yollari_dogrula(&tek(Hedef::Claude, ev), &y).unwrap_err();
        assert!(e.to_string().contains("ev klasörünün"), "{e}");
    }

    #[test]
    fn gecersiz_yollar_atilir() {
        let t = tempfile::tempdir().unwrap();
        let y = yasaklar(t.path());
        let iyi = t.path().join("iyi");
        fs::create_dir_all(&iyi).unwrap();
        let mut a = tek(Hedef::Claude, iyi.clone());
        a.ozel_yollar.insert(Hedef::Antigravity, t.path().join("yok"));
        gecersiz_yollari_at(&mut a, &y);
        assert_eq!(a.ozel_yollar.len(), 1);
        assert_eq!(a.ozel_yollar[&Hedef::Claude], iyi);
    }
}
