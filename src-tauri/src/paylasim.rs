//! Paylaşılan skill listesi bağlantıları (`skilllb://liste?...`).
//!
//! Rust yalnız ön eleme yapar: bağlantı `skilllb://` ile başlamalı, en çok 4096 karakter olmalı ve
//! denetim karakteri içermemeli. Asıl ayrıştırma ve doğrulama arayüzde (`src/lib/paylasim.ts › listeCoz`).

use std::sync::Mutex;

pub const SEMA: &str = "skilllb://";
pub const EN_UZUN: usize = 4096;
/// Arayüze gönderilen olayın adı.
pub const OLAY: &str = "liste-acildi";

/// Tek bir argüman geçerli bir `skilllb://` bağlantısı mı? Geçerliyse (tırnaklar atılmış) döndürür.
pub fn baglanti_sec(arg: &str) -> Option<String> {
    let a = arg.trim().trim_matches('"');
    if a.len() > EN_UZUN || a.len() <= SEMA.len() {
        return None;
    }
    if !a.get(..SEMA.len()).is_some_and(|on| on.eq_ignore_ascii_case(SEMA)) {
        return None;
    }
    if a.chars().any(|c| c.is_control()) {
        return None;
    }
    Some(a.to_string())
}

/// Komut satırı argümanlarındaki ilk geçerli bağlantı.
pub fn argumanlardan<I, S>(args: I) -> Option<String>
where
    I: IntoIterator<Item = S>,
    S: AsRef<str>,
{
    args.into_iter().find_map(|a| baglanti_sec(a.as_ref()))
}

/// Uygulama açılırken gelen (henüz arayüze verilmemiş) bağlantı.
#[derive(Default)]
pub struct BekleyenBaglanti(pub Mutex<Option<String>>);

impl BekleyenBaglanti {
    pub fn koy(&self, b: String) {
        if let Ok(mut k) = self.0.lock() {
            *k = Some(b);
        }
    }
}

/// Arayüz açılışta bir kez çağırır: bekleyen bağlantıyı alır ve siler.
#[tauri::command]
pub fn bekleyen_liste_baglantisi(durum: tauri::State<'_, BekleyenBaglanti>) -> Option<String> {
    durum.0.lock().ok().and_then(|mut k| k.take())
}

#[cfg(test)]
mod testler {
    use super::*;

    #[test]
    fn baglanti_sema_kontrolu() {
        assert_eq!(baglanti_sec("skilllb://liste?v=1&s=pdf").as_deref(), Some("skilllb://liste?v=1&s=pdf"));
        assert_eq!(baglanti_sec("\"SkillLB://liste?v=1&s=pdf\"").as_deref(), Some("SkillLB://liste?v=1&s=pdf"));
        assert_eq!(baglanti_sec("https://evil.com/liste.html"), None);
        assert_eq!(baglanti_sec("skilllb://"), None);
        assert_eq!(baglanti_sec("skilllb://liste?ad=a\u{7}b"), None);
        assert_eq!(baglanti_sec("C:\\Program Files\\SkillLB\\skilllb.exe"), None);
        assert_eq!(baglanti_sec("skilllbx://liste"), None);
    }

    #[test]
    fn baglanti_uzunluk_siniri() {
        let tam = format!("skilllb://liste?s={}", "a".repeat(EN_UZUN - "skilllb://liste?s=".len()));
        assert_eq!(tam.len(), EN_UZUN);
        assert!(baglanti_sec(&tam).is_some());
        assert!(baglanti_sec(&format!("{tam}a")).is_none());
    }

    #[test]
    fn argumanlardan_ilk_gecerli() {
        let args = ["skilllb.exe", "--flag", "skilllb://liste?v=1&s=pdf", "skilllb://liste?v=1&s=docx"];
        assert_eq!(argumanlardan(args).as_deref(), Some("skilllb://liste?v=1&s=pdf"));
        assert_eq!(argumanlardan(["skilllb.exe"]), None);
    }

    #[test]
    fn bekleyen_bir_kez_alinir() {
        let b = BekleyenBaglanti::default();
        b.koy("skilllb://liste?v=1&s=pdf".into());
        assert_eq!(b.0.lock().unwrap().take().as_deref(), Some("skilllb://liste?v=1&s=pdf"));
        assert!(b.0.lock().unwrap().take().is_none());
    }
}
