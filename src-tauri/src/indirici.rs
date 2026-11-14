//! Ağdan dosya indirme. Skill dosyaları yalnızca raw.githubusercontent.com'dan gelir.

use crate::hata::Hata;
use crate::yol::{goreli_yol_dogrula, repo_dogrula, sha_dogrula, url_yolu};
use std::io::Read;
use std::sync::OnceLock;
use std::time::Duration;

pub trait Indirici: Send + Sync {
    fn indir(&self, url: &str) -> Result<Vec<u8>, Hata>;
}

pub const HAM_ONEK: &str = "https://raw.githubusercontent.com/";
/// Tek dosya için üst sınır.
pub const EN_BUYUK_DOSYA: u64 = 50 * 1024 * 1024;
/// Katalog dosyası için üst sınır.
pub const EN_BUYUK_KATALOG: u64 = 20 * 1024 * 1024;

/// Zaman aşımı (bağlantı + okuma, istek başına).
const ZAMAN_ASIMI: Duration = Duration::from_secs(30);

/// `https://raw.githubusercontent.com/{repo}/{sha}/{yol}/{dosya}`. Her parça önce doğrulanır,
/// `yol` ve `dosya` parça parça yüzde kodlanır: `%2e%2e`, `#`, `?` adresi `{repo}/{sha}` dışına taşıyamaz.
pub fn ham_url(repo: &str, sha: &str, skill_yolu: &str, dosya: &str) -> Result<String, Hata> {
    repo_dogrula(repo)?;
    sha_dogrula(sha)?;
    goreli_yol_dogrula(skill_yolu)?;
    goreli_yol_dogrula(dosya)?;
    Ok(format!("{HAM_ONEK}{repo}/{sha}/{}/{}", url_yolu(skill_yolu), url_yolu(dosya)))
}

/// Hangi adreslere izin verildiği.
enum Izin {
    /// `/` ile biten önek: `raw.githubusercontent.com.evil.com` ya da `...com@evil` geçemez.
    Onek(String),
    /// Yalnızca bu adres (birebir).
    Tam(String),
}

impl Izin {
    fn uyar_mi(&self, url: &str) -> bool {
        match self {
            Izin::Onek(o) => o.ends_with('/') && url.starts_with(o.as_str()),
            Izin::Tam(t) => url == t,
        }
    }

    fn https_mi(&self) -> bool {
        match self {
            Izin::Onek(a) | Izin::Tam(a) => a.starts_with("https://"),
        }
    }
}

/// Yalnızca izinli adresleri indirir (`ham`: raw.githubusercontent.com öneki, `katalog`:
/// yalnız `KATALOG_URL`), yönlendirme izlemez, gövdeyi `sinir` bayt ile sınırlar.
/// HTTP istemcisi ilk istekte bir kez kurulur ve sonra yeniden kullanılır.
pub struct HttpIndirici {
    izin: Izin,
    sinir: u64,
    vekil: bool,
    istemci: OnceLock<reqwest::blocking::Client>,
}

impl HttpIndirici {
    fn yeni(izin: Izin, sinir: u64, vekil: bool) -> Self {
        HttpIndirici { izin, sinir, vekil, istemci: OnceLock::new() }
    }

    pub fn ham() -> Self {
        Self::yeni(Izin::Onek(HAM_ONEK.into()), EN_BUYUK_DOSYA, true)
    }

    /// Yalnızca `KATALOG_URL` adresini indirir (birebir eşleşme), 20 MB sınırıyla.
    pub fn katalog() -> Self {
        Self::yeni(Izin::Tam(crate::katalog::KATALOG_URL.into()), EN_BUYUK_KATALOG, true)
    }

    fn istemci(&self) -> Result<&reqwest::blocking::Client, Hata> {
        if let Some(c) = self.istemci.get() {
            return Ok(c);
        }
        let mut b = reqwest::blocking::Client::builder()
            .user_agent("SkillLB")
            .timeout(ZAMAN_ASIMI)
            .connect_timeout(ZAMAN_ASIMI)
            .redirect(reqwest::redirect::Policy::none())
            .https_only(self.izin.https_mi());
        if !self.vekil {
            b = b.no_proxy();
        }
        let c = b.build().map_err(|e| Hata::Ag(e.to_string()))?;
        // Aynı anda iki istek kurduysa biri kazanır; ötekisi atılır.
        let _ = self.istemci.set(c);
        Ok(self.istemci.get().expect("istemci az önce kuruldu"))
    }
}

impl Indirici for HttpIndirici {
    fn indir(&self, url: &str) -> Result<Vec<u8>, Hata> {
        if !self.izin.uyar_mi(url) {
            return Err(Hata::IzinsizYol(url.to_string()));
        }
        let ag = |e: reqwest::Error| Hata::Ag(e.to_string());
        let yanit = self.istemci()?.get(url).send().map_err(ag)?;
        let durum = yanit.status();
        if !durum.is_success() {
            // 3xx da buraya düşer: yönlendirme izlenmez.
            return Err(Hata::Ag(format!("{url}: HTTP {durum}")));
        }
        if yanit.content_length().is_some_and(|n| n > self.sinir) {
            return Err(boyut_hatasi(self.sinir));
        }
        sinirli_oku(yanit, self.sinir)
    }
}

fn boyut_hatasi(sinir: u64) -> Hata {
    Hata::Gecersiz(format!("dosya {} MB sınırını aşıyor", sinir.div_ceil(1024 * 1024)))
}

/// En çok `sinir` bayt okur; fazlası varsa hata döner (Content-Length yalan söyleyebilir).
fn sinirli_oku(r: impl Read, sinir: u64) -> Result<Vec<u8>, Hata> {
    let mut v = Vec::new();
    r.take(sinir.saturating_add(1)).read_to_end(&mut v).map_err(|e| Hata::Ag(e.to_string()))?;
    if v.len() as u64 > sinir { Err(boyut_hatasi(sinir)) } else { Ok(v) }
}

#[cfg(test)]
mod testler {
    use super::*;
    use std::io::{Read, Write};
    use std::net::TcpListener;
    use std::thread::JoinHandle;

    const SHA: &str = "0123456789abcdef0123456789abcdef01234567";

    #[test]
    fn ham_url_bicimi() {
        assert_eq!(
            ham_url("anthropics/skills", SHA, "skills/pdf", "scripts/a.py").unwrap(),
            format!("https://raw.githubusercontent.com/anthropics/skills/{SHA}/skills/pdf/scripts/a.py")
        );
    }

    #[test]
    fn ham_url_kodlar() {
        assert_eq!(
            ham_url("a/b", SHA, "a/%2e%2e/b", "C#.md").unwrap(),
            format!("https://raw.githubusercontent.com/a/b/{SHA}/a/%252e%252e/b/C%23.md")
        );
        assert!(ham_url("a/b", SHA, "x", "Türkçe dosya.md").unwrap().ends_with("/x/T%C3%BCrk%C3%A7e%20dosya.md"));
    }

    #[test]
    fn ham_url_dogrular() {
        assert!(matches!(ham_url("a/b/c", SHA, "x", "y"), Err(Hata::Gecersiz(_))));
        assert!(matches!(ham_url("a/b", "main", "x", "y"), Err(Hata::Gecersiz(_))));
        assert!(matches!(ham_url("a/b", &SHA.to_uppercase(), "x", "y"), Err(Hata::Gecersiz(_))));
        assert!(matches!(ham_url("a/b", SHA, "../x", "y"), Err(Hata::Gecersiz(_))));
        assert!(matches!(ham_url("a/b", SHA, "x", "a/../../y"), Err(Hata::Gecersiz(_))));
        assert!(matches!(ham_url("a/b", SHA, "x", "a?b"), Err(Hata::Gecersiz(_))));
    }

    #[test]
    fn http_yalniz_ham_adres() {
        let i = HttpIndirici::ham();
        for kotu in [
            "https://example.com/x",
            "https://raw.githubusercontent.com.evil.com/x",
            "https://raw.githubusercontent.com@evil.com/x",
            "http://raw.githubusercontent.com/a/b",
            "https://raw.githubusercontent.com",
            "file:///C:/Windows/win.ini",
            "",
        ] {
            assert!(matches!(i.indir(kotu), Err(Hata::IzinsizYol(_))), "{kotu:?} reddedilmeliydi");
        }
    }

    #[test]
    fn sinirli_oku_siniri_asamaz() {
        assert_eq!(sinirli_oku(&b"merhaba"[..], 7).unwrap(), b"merhaba");
        assert!(sinirli_oku(&b"merhaba!"[..], 7).is_err());
    }

    /// 127.0.0.1 üzerinde tek isteğe yanıt veren sunucu; gelen isteği döndürür.
    fn sunucu(yanit: &'static [u8]) -> (String, JoinHandle<String>) {
        let l = TcpListener::bind("127.0.0.1:0").unwrap();
        let port = l.local_addr().unwrap().port();
        let h = std::thread::spawn(move || {
            let (mut s, _) = l.accept().unwrap();
            let mut istek = Vec::new();
            let mut tampon = [0u8; 4096];
            while !istek.windows(4).any(|w| w == b"\r\n\r\n") {
                let n = s.read(&mut tampon).unwrap();
                if n == 0 {
                    break;
                }
                istek.extend_from_slice(&tampon[..n]);
            }
            let _ = s.write_all(yanit);
            String::from_utf8_lossy(&istek).into_owned()
        });
        (format!("http://127.0.0.1:{port}/"), h)
    }

    fn yerel(onek: &str, sinir: u64) -> HttpIndirici {
        HttpIndirici::yeni(Izin::Onek(onek.into()), sinir, false)
    }

    #[test]
    fn http_katalog_yalniz_tam_adres() {
        let i = HttpIndirici::katalog();
        let k = crate::katalog::KATALOG_URL;
        for kotu in [
            format!("{k}?x=1"),
            format!("{k}/"),
            format!("{k}#a"),
            k.to_uppercase(),
            k.replace("https://", "http://"),
            "https://csynemes1s.github.io/skilllb-katalog/baska.json".into(),
            "https://raw.githubusercontent.com/a/b/c".into(),
            String::new(),
        ] {
            assert!(matches!(i.indir(&kotu), Err(Hata::IzinsizYol(_))), "{kotu:?} reddedilmeliydi");
        }
        assert_eq!(i.sinir, EN_BUYUK_KATALOG);
        assert!(i.izin.uyar_mi(k));
    }

    #[test]
    fn http_istemci_yeniden_kullanilir() {
        let (onek, h1) = sunucu(b"HTTP/1.1 200 OK\r\nContent-Length: 1\r\nConnection: close\r\n\r\na");
        let i = yerel(&onek, 10);
        i.indir(&format!("{onek}x")).unwrap();
        h1.join().unwrap();
        let ilk = i.istemci.get().map(|c| c as *const _);
        assert!(ilk.is_some());
        assert!(i.istemci().is_ok_and(|c| Some(c as *const _) == ilk));
    }

    #[test]
    fn http_basarili_ve_user_agent() {
        let (onek, h) = sunucu(b"HTTP/1.1 200 OK\r\nContent-Length: 7\r\nConnection: close\r\n\r\nmerhaba");
        let v = yerel(&onek, 100).indir(&format!("{onek}a/b.md")).unwrap();
        assert_eq!(v, b"merhaba");
        let istek = h.join().unwrap().to_ascii_lowercase();
        assert!(istek.contains("user-agent: skilllb\r\n"), "{istek}");
    }

    #[test]
    fn http_yonlendirme_izlenmez() {
        let (onek, h) = sunucu(
            b"HTTP/1.1 302 Found\r\nLocation: https://example.com/x\r\nContent-Length: 0\r\nConnection: close\r\n\r\n",
        );
        assert!(matches!(yerel(&onek, 100).indir(&format!("{onek}x")), Err(Hata::Ag(_))));
        h.join().unwrap();
    }

    #[test]
    fn http_boyut_siniri_content_length() {
        let (onek, h) = sunucu(b"HTTP/1.1 200 OK\r\nContent-Length: 1000\r\nConnection: close\r\n\r\nabc");
        assert!(yerel(&onek, 10).indir(&format!("{onek}x")).is_err());
        h.join().unwrap();
    }

    #[test]
    fn http_boyut_siniri_uzunluksuz_govde() {
        let (onek, h) = sunucu(b"HTTP/1.1 200 OK\r\nConnection: close\r\n\r\n0123456789abcdefghij");
        assert!(yerel(&onek, 10).indir(&format!("{onek}x")).is_err());
        h.join().unwrap();
    }

    #[test]
    fn http_sikistirma_acilmaz_ve_istenmez() {
        // reqwest'in gzip/brotli/deflate özelliği (başka bir bağımlılık yüzünden) açılırsa gövde
        // sınırı açılmış veri yerine sıkıştırılmış veriye uygulanırdı (zip bombası). Gövde ham gelmeli.
        let govde: &[u8] = b"\x1f\x8b\x08\x00\x00\x00\x00\x00\x00\x03\x4b\x4c\x4a\x06\x00\xc2\x41\x24\x35\x03\x00\x00\x00";
        let yanit: &'static [u8] = Box::leak(
            [
                &b"HTTP/1.1 200 OK\r\nContent-Encoding: gzip\r\nContent-Length: 23\r\nConnection: close\r\n\r\n"[..],
                govde,
            ]
            .concat()
            .into_boxed_slice(),
        );
        let (onek, h) = sunucu(yanit);
        assert_eq!(yerel(&onek, 100).indir(&format!("{onek}x")).unwrap(), govde);
        let istek = h.join().unwrap().to_ascii_lowercase();
        assert!(!istek.contains("accept-encoding"), "{istek}");
    }

    #[test]
    fn http_hata_kodu_ag_hatasi() {
        let (onek, h) = sunucu(b"HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n");
        assert!(matches!(yerel(&onek, 10).indir(&format!("{onek}x")), Err(Hata::Ag(_))));
        h.join().unwrap();
    }
}
