//! Katalog indirme ve önbellek: `<app_data>/katalog.json`.

use crate::hata::Hata;
use crate::indirici::Indirici;
use crate::kayit::atomik_yaz;
use crate::kurulum::KurIstegi;
use crate::yol::gercek_alt_yol;
use serde::{Deserialize, Serialize};
use std::fs;
use std::io;
use std::path::{Path, PathBuf};

pub const KATALOG_URL: &str = "https://csynemes1s.github.io/skilllb-katalog/catalog.json";

/// Önbellekten dönüldüğünde arayüzde gösterilen uyarı.
pub const CEVRIMDISI_UYARISI: &str = "İnternete bağlanılamadı, son indirilen katalog gösteriliyor.";

#[derive(Serialize, Debug, Clone, PartialEq)]
pub struct KatalogSonucu {
    pub json: String,
    pub onbellekten: bool,
    pub uyari: Option<String>,
}

fn onbellek_yolu(veri: &Path) -> PathBuf {
    veri.join("katalog.json")
}

/// Metin geçerli bir JSON mu? Şema doğrulaması arayüzde yapılır.
fn gecerli_json(v: Vec<u8>) -> Option<String> {
    let s = String::from_utf8(v).ok()?;
    serde_json::from_str::<serde::de::IgnoredAny>(&s).ok()?;
    Some(s)
}

/// Önbellekteki katalog; yoksa, okunamıyorsa ya da bozuksa `None`.
pub fn onbellek_oku(veri: &Path) -> Option<String> {
    let yol = gercek_alt_yol(veri, &onbellek_yolu(veri)).ok()?;
    match fs::read(&yol) {
        Ok(v) => gecerli_json(v),
        Err(e) if e.kind() == io::ErrorKind::NotFound => None,
        Err(e) => {
            eprintln!("katalog önbelleği okunamadı: {e}");
            None
        }
    }
}

/// Kataloğu indirir. Başarılı ve geçerli JSON ise `veri/katalog.json`a atomik yazar.
/// İndirilemezse ya da gelen içerik JSON değilse (ör. ağ geçidinin HTML sayfası) önbellek
/// varsa `{onbellekten: true, uyari: Some(..)}`, yoksa `Hata::Ag`. Bozuk içerik önbelleği ezmez.
pub fn katalog_getir(veri: &Path, ind: &dyn Indirici) -> Result<KatalogSonucu, Hata> {
    if !veri.is_absolute() {
        return Err(Hata::IzinsizYol(veri.display().to_string()));
    }
    let hata = match ind.indir(KATALOG_URL) {
        Ok(v) => match gecerli_json(v) {
            Some(json) => {
                // Önbelleğe yazılamaması kataloğu göstermeye engel değil.
                if let Err(e) = atomik_yaz(&onbellek_yolu(veri), json.as_bytes()) {
                    eprintln!("katalog önbelleğe yazılamadı: {e}");
                }
                return Ok(KatalogSonucu { json, onbellekten: false, uyari: None });
            }
            None => Hata::Ag("katalog geçerli bir JSON değil".into()),
        },
        Err(e) => e,
    };
    match onbellek_oku(veri) {
        Some(json) => {
            eprintln!("katalog indirilemedi, önbellek kullanılıyor: {hata:?}");
            Ok(KatalogSonucu { json, onbellekten: true, uyari: Some(CEVRIMDISI_UYARISI.into()) })
        }
        None => Err(match hata {
            Hata::Ag(d) => Hata::Ag(d),
            diger => Hata::Ag(diger.to_string()),
        }),
    }
}

#[derive(Deserialize)]
struct KatalogKaynak {
    repo: String,
    yol: String,
    sha: String,
}

#[derive(Deserialize)]
struct KatalogDosya {
    yol: String,
}

/// Katalogdaki bir skill'in kurulum için gereken alanları (bilinmeyen alanlar atılır).
#[derive(Deserialize)]
struct KatalogSkilli {
    kaynak: KatalogKaynak,
    dosyalar: Vec<KatalogDosya>,
}

fn sirali(mut v: Vec<&str>) -> Vec<&str> {
    v.sort_unstable();
    v
}

/// Kurulum/zip isteği katalogdaki kayıtla birebir aynı mı (id → repo, yol, sha, dosyalar)?
/// Arayüz (webview) güvenilmez sayılır: katalogda olmayan bir repodan ya da sha'dan,
/// katalogda listelenmeyen dosyalarla kurulum yapılamaz. Dosya sırası önemli değildir.
pub fn istek_katalogda(json: &str, i: &KurIstegi) -> Result<(), Hata> {
    let yenile = |neden: &str| {
        Hata::Gecersiz(format!("{} {neden}. Kataloğu yenileyip tekrar dene.", i.skill_id))
    };
    #[derive(Deserialize)]
    struct Kaba {
        skills: Vec<serde_json::Value>,
    }
    let k: Kaba = serde_json::from_str(json).map_err(|_| yenile("için katalog okunamadı"))?;
    // Tek bir bozuk kayıt diğerlerini engellemesin: yalnız istenen kayıt ayrıştırılır.
    let ham = k
        .skills
        .into_iter()
        .find(|s| s.get("id").and_then(|v| v.as_str()) == Some(i.skill_id.as_str()))
        .ok_or_else(|| yenile("katalogda yok"))?;
    let s: KatalogSkilli = serde_json::from_value(ham).map_err(|_| yenile("katalog kaydı okunamadı"))?;
    let ayni = s.kaynak.repo == i.repo
        && s.kaynak.yol == i.yol
        && s.kaynak.sha == i.sha
        && sirali(s.dosyalar.iter().map(|d| d.yol.as_str()).collect())
            == sirali(i.dosyalar.iter().map(String::as_str).collect());
    if ayni { Ok(()) } else { Err(yenile("için istenen kaynak katalogdakiyle uyuşmuyor")) }
}

#[cfg(test)]
mod testler {
    use super::*;
    use std::sync::Mutex;

    /// Her çağrıda sıradaki yanıtı döndürür ve istenen adresi kaydeder.
    struct Sahte {
        yanit: Result<Vec<u8>, ()>,
        urller: Mutex<Vec<String>>,
    }

    impl Sahte {
        fn ok(s: &str) -> Self {
            Sahte { yanit: Ok(s.as_bytes().to_vec()), urller: Mutex::new(vec![]) }
        }
        fn ag_hatasi() -> Self {
            Sahte { yanit: Err(()), urller: Mutex::new(vec![]) }
        }
    }

    impl Indirici for Sahte {
        fn indir(&self, url: &str) -> Result<Vec<u8>, Hata> {
            self.urller.lock().unwrap().push(url.into());
            self.yanit.clone().map_err(|()| Hata::Ag("bağlantı yok".into()))
        }
    }

    fn veri() -> (tempfile::TempDir, PathBuf) {
        let t = tempfile::tempdir().unwrap();
        let v = t.path().join("Ayşe Ç").join("veri");
        (t, v)
    }

    #[test]
    fn katalog_basarili_onbellege_yazar() {
        let (_t, v) = veri();
        let ind = Sahte::ok(r#"{"skills":[]}"#);
        let s = katalog_getir(&v, &ind).unwrap();
        assert_eq!(s, KatalogSonucu { json: r#"{"skills":[]}"#.into(), onbellekten: false, uyari: None });
        assert_eq!(*ind.urller.lock().unwrap(), vec![KATALOG_URL.to_string()]);
        assert_eq!(fs::read_to_string(v.join("katalog.json")).unwrap(), r#"{"skills":[]}"#);
        // Geride .tmp kalmaz; ikinci indirme öncekinin yerine geçer.
        katalog_getir(&v, &Sahte::ok("[1]")).unwrap();
        assert_eq!(fs::read_to_string(v.join("katalog.json")).unwrap(), "[1]");
        let adlar: Vec<_> =
            fs::read_dir(&v).unwrap().map(|e| e.unwrap().file_name().into_string().unwrap()).collect();
        assert_eq!(adlar, vec!["katalog.json"]);
    }

    #[test]
    fn katalog_ag_hatasi_onbellekten() {
        let (_t, v) = veri();
        fs::create_dir_all(&v).unwrap();
        fs::write(v.join("katalog.json"), r#"{"eski":true}"#).unwrap();
        let s = katalog_getir(&v, &Sahte::ag_hatasi()).unwrap();
        assert!(s.onbellekten);
        assert_eq!(s.json, r#"{"eski":true}"#);
        assert_eq!(s.uyari.as_deref(), Some(CEVRIMDISI_UYARISI));
        let json = serde_json::to_value(&s).unwrap();
        assert_eq!(json["onbellekten"], true);
        assert!(json["uyari"].as_str().unwrap().contains("İnternete bağlanılamadı"));
    }

    #[test]
    fn katalog_onbellek_yok_hata() {
        let (_t, v) = veri();
        assert!(matches!(katalog_getir(&v, &Sahte::ag_hatasi()), Err(Hata::Ag(_))));
        // Bozuk önbellek de yok sayılır.
        fs::create_dir_all(&v).unwrap();
        fs::write(v.join("katalog.json"), "{yarım").unwrap();
        assert!(matches!(katalog_getir(&v, &Sahte::ag_hatasi()), Err(Hata::Ag(_))));
    }

    #[test]
    fn katalog_bozuk_json_onbellegi_ezmez() {
        let (_t, v) = veri();
        fs::create_dir_all(&v).unwrap();
        fs::write(v.join("katalog.json"), r#"{"eski":true}"#).unwrap();
        let s = katalog_getir(&v, &Sahte::ok("<html>")).unwrap();
        assert!(s.onbellekten && s.uyari.is_some());
        assert_eq!(s.json, r#"{"eski":true}"#);
        assert_eq!(fs::read_to_string(v.join("katalog.json")).unwrap(), r#"{"eski":true}"#);
        // Önbellek yoksa bozuk içerik hata olur ve diske yazılmaz.
        let (_t2, v2) = veri();
        assert!(matches!(katalog_getir(&v2, &Sahte::ok("<html>")), Err(Hata::Ag(_))));
        assert!(!v2.join("katalog.json").exists());
    }

    const SHA: &str = "0a64e398ec6bb34a494f0c347e8ccae53a862f8e";

    fn katalog_json() -> String {
        serde_json::json!({
            "surum": 1,
            "skills": [
                {"id": "bozuk"},
                {"id": "pdf", "ad": "PDF", "bilinmeyen": 1,
                 "kaynak": {"repo": "anthropics/skills", "yol": "skills/pdf", "dal": "main", "sha": SHA, "url": "https://x"},
                 "dosyalar": [{"yol": "SKILL.md", "boyut": 3}, {"yol": "scripts/a.py", "boyut": 4}]}
            ]
        })
        .to_string()
    }

    fn istek() -> KurIstegi {
        KurIstegi {
            skill_id: "pdf".into(),
            repo: "anthropics/skills".into(),
            sha: SHA.into(),
            yol: "skills/pdf".into(),
            dosyalar: vec!["SKILL.md".into(), "scripts/a.py".into()],
            uzerine_yaz: false,
        }
    }

    #[test]
    fn istek_katalogla_ayni_kabul() {
        let j = katalog_json();
        istek_katalogda(&j, &istek()).unwrap();
        let mut i = istek();
        i.dosyalar.reverse();
        i.uzerine_yaz = true;
        istek_katalogda(&j, &i).unwrap();
    }

    #[test]
    fn istek_katalogda_yoksa_ya_da_uyusmuyorsa_red() {
        let j = katalog_json();
        let degistir: Vec<fn(&mut KurIstegi)> = vec![
            |i| i.skill_id = "yok".into(),
            |i| i.skill_id = "bozuk".into(),
            |i| i.repo = "kotu/repo".into(),
            |i| i.sha = "b".repeat(40),
            |i| i.yol = "skills/docx".into(),
            |i| i.dosyalar.push("x.py".into()),
            |i| i.dosyalar.pop().map(|_| ()).unwrap_or(()),
            |i| i.dosyalar = vec!["SKILL.md".into(), "SKILL.md".into()],
        ];
        for (n, f) in degistir.into_iter().enumerate() {
            let mut i = istek();
            f(&mut i);
            assert!(matches!(istek_katalogda(&j, &i), Err(Hata::Gecersiz(_))), "{n}");
        }
        assert!(matches!(istek_katalogda("{yarım", &istek()), Err(Hata::Gecersiz(_))));
        assert!(matches!(istek_katalogda("{}", &istek()), Err(Hata::Gecersiz(_))));
    }

    #[test]
    fn katalog_goreli_veri_reddedilir() {
        let ind = Sahte::ok("{}");
        assert!(matches!(katalog_getir(Path::new("veri"), &ind), Err(Hata::IzinsizYol(_))));
        assert!(ind.urller.lock().unwrap().is_empty());
    }
}
