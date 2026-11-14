//! Uygulamanın ortak hata tipi ve arayüze giden hata yanıtı.

use serde::Serialize;

#[derive(Debug, thiserror::Error, Serialize)]
#[serde(tag = "tur", content = "detay")]
pub enum Hata {
    #[error("İnternet bağlantısı yok ya da GitHub'a ulaşılamadı. Bağlantını kontrol edip tekrar dene.")]
    Ag(String),
    #[error("Bu klasöre yazılamadı: {0}. Claude veya Antigravity açıksa kapatıp tekrar dene.")]
    IzinReddi(String),
    #[error("Uygulama bu yola yazamaz: {0}")]
    IzinsizYol(String),
    #[error("Geçersiz skill bilgisi: {0}")]
    Gecersiz(String),
    #[error("Bu adda bir klasör zaten var ve SkillLB tarafından kurulmamış: {0}")]
    HedefDolu(String),
    #[error("Bu araç bu bilgisayarda bulunamadı: {0}. Ayarlardan klasörünü gösterebilirsin.")]
    AracYok(String),
    #[error("Dosya hatası: {0}")]
    Io(String),
}

impl Hata {
    /// Varyant adı; arayüz hata türünü buna göre ayırt eder.
    pub fn tur(&self) -> &'static str {
        match self {
            Hata::Ag(_) => "Ag",
            Hata::IzinReddi(_) => "IzinReddi",
            Hata::IzinsizYol(_) => "IzinsizYol",
            Hata::Gecersiz(_) => "Gecersiz",
            Hata::HedefDolu(_) => "HedefDolu",
            Hata::AracYok(_) => "AracYok",
            Hata::Io(_) => "Io",
        }
    }
}

impl From<std::io::Error> for Hata {
    fn from(e: std::io::Error) -> Self {
        match e.kind() {
            std::io::ErrorKind::PermissionDenied => Hata::IzinReddi(e.to_string()),
            _ => Hata::Io(e.to_string()),
        }
    }
}

/// Komutların arayüze döndürdüğü hata: `{ tur, mesaj }`.
#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct HataYaniti {
    pub tur: String,
    pub mesaj: String,
}

impl From<Hata> for HataYaniti {
    fn from(h: Hata) -> Self {
        HataYaniti { tur: h.tur().to_string(), mesaj: h.to_string() }
    }
}

#[cfg(test)]
mod testler {
    use super::*;
    use std::io;

    #[test]
    fn hata_izin_reddi_mesaji() {
        let h: Hata = io::Error::new(io::ErrorKind::PermissionDenied, "erişim reddedildi").into();
        assert!(matches!(h, Hata::IzinReddi(_)));
        assert!(h.to_string().contains("kapatıp tekrar dene"));
    }

    #[test]
    fn hata_diger_io_hatasi() {
        let h: Hata = io::Error::new(io::ErrorKind::NotFound, "yok").into();
        assert!(matches!(h, Hata::Io(_)));
    }

    #[test]
    fn hata_yaniti_tur_ve_mesaj() {
        let y: HataYaniti = Hata::HedefDolu("pdf".into()).into();
        assert_eq!(y.tur, "HedefDolu");
        assert!(y.mesaj.contains("pdf"));
        let json = serde_json::to_value(&y).unwrap();
        assert_eq!(json["tur"], "HedefDolu");
        assert!(json["mesaj"].as_str().unwrap().contains("SkillLB"));

        let y: HataYaniti = Hata::IzinReddi("x".into()).into();
        assert_eq!(y.tur, "IzinReddi");
    }

    #[test]
    fn hata_tur_serde_etiketiyle_ayni() {
        // `tur()` elle yazıldığı için serde etiketinden sapmasın.
        for h in [
            Hata::Ag(String::new()),
            Hata::IzinReddi(String::new()),
            Hata::IzinsizYol(String::new()),
            Hata::Gecersiz(String::new()),
            Hata::HedefDolu(String::new()),
            Hata::AracYok(String::new()),
            Hata::Io(String::new()),
        ] {
            let json = serde_json::to_value(&h).unwrap();
            assert_eq!(json["tur"], h.tur());
        }
    }

    #[test]
    fn hata_serilestirme_tur_detay() {
        let json = serde_json::to_value(Hata::Ag("zaman aşımı".into())).unwrap();
        assert_eq!(json["tur"], "Ag");
        assert_eq!(json["detay"], "zaman aşımı");
    }
}
