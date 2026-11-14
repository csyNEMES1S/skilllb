//! Kimlik, depo, sha ve dosya yolu doğrulamaları. Regex kullanılmaz.

use crate::hata::Hata;
use std::ffi::{OsStr, OsString};
use std::path::{Component, Path, PathBuf, Prefix};

fn gecersiz(ne: &str, deger: &str) -> Hata {
    Hata::Gecersiz(format!("{ne} kabul edilmiyor ({deger:?})"))
}

/// `^[a-z0-9][a-z0-9-]{0,63}$`; ayrıca Windows aygıt adları (`con`, `nul`, `com1`…)
/// reddedilir, çünkü kimlik `kok/<id>` ve `veri/zip/<id>.zip` adlarında kullanılır.
pub fn skill_id_dogrula(id: &str) -> Result<(), Hata> {
    let b = id.as_bytes();
    let ilk_iyi = matches!(b.first(), Some(c) if c.is_ascii_lowercase() || c.is_ascii_digit());
    let geri_iyi = b.iter().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || *c == b'-');
    if ilk_iyi && geri_iyi && b.len() <= 64 && !ayrilmis_ad_mi(id) {
        Ok(())
    } else {
        Err(gecersiz("skill kimliği", id))
    }
}

/// Windows'un ayrılmış aygıt adları (uzantılı hâlleri de ayrılmıştır: `con.txt`).
fn ayrilmis_ad_mi(parca: &str) -> bool {
    let govde = parca.split('.').next().unwrap_or("").trim_end_matches(' ').to_ascii_uppercase();
    match govde.as_str() {
        "CON" | "PRN" | "AUX" | "NUL" | "CONIN$" | "CONOUT$" => true,
        _ => {
            let mut k = govde.chars();
            let on: String = k.by_ref().take(3).collect();
            let son: Vec<char> = k.collect();
            (on == "COM" || on == "LPT")
                && son.len() == 1
                && matches!(son[0], '0'..='9' | '\u{b9}' | '\u{b2}' | '\u{b3}')
        }
    }
}

/// NTFS'te bir ad en çok 255 UTF-16 birimidir.
const EN_UZUN_PARCA: usize = 255;
/// Göreli yolun toplam uzunluğu (karakter). Kök + kimlik eklenince de makul kalsın.
const EN_UZUN_YOL: usize = 1024;

/// Kod sayfası dönüşümünde ("best-fit") `/ \ : .` ya da başka bir yol karakterine
/// dönüşebilen benzerler. SkillLB geniş karakterli API kullandığı için kendisi etkilenmez;
/// ama zip'i ya da klasörü açan başka araçlar etkilenebilir.
fn benzer_ayrac_mi(c: char) -> bool {
    matches!(c,
        '\u{FF01}'..='\u{FF5E}'          // tam genişlikli ASCII (／ ＼ ： ． ＊ ？ …)
        | '\u{2215}' | '\u{2216}' | '\u{2044}' | '\u{29F8}' | '\u{29F9}' // ∕ ∖ ⁄ ⧸ ⧹
        | '\u{FE68}' | '\u{FE55}' | '\u{FE13}' | '\u{2236}' | '\u{A789}' // ﹨ ﹕ ︓ ∶ ꞉
        | '\u{FE52}' | '\u{2024}' | '\u{2025}' | '\u{2026}'              // ﹒ ․ ‥ …
        | '\u{00A5}' | '\u{20A9}'        // ¥ (cp932) ve ₩ (cp949) ters bölü olarak gösterilir
    )
}

/// Adı gizleyen ya da tersine çeviren biçim karakterleri (`SKILL\u{202E}dm.exe` gibi).
fn gorunmez_mi(c: char) -> bool {
    matches!(c,
        '\u{00AD}' | '\u{034F}' | '\u{061C}' | '\u{180E}'
        | '\u{200B}'..='\u{200F}' | '\u{202A}'..='\u{202E}' | '\u{2060}'..='\u{2069}'
        | '\u{FE00}'..='\u{FE0F}' | '\u{FEFF}' | '\u{FFF9}'..='\u{FFFB}'
    )
}

/// Katalogdaki göreli dosya yolu (`/` ayraçlı). Kök dışına çıkabilen ya da
/// Windows'ta sorun çıkaran her biçim reddedilir.
pub fn goreli_yol_dogrula(yol: &str) -> Result<(), Hata> {
    let kotu_karakter = |c: char| {
        c.is_control()
            || matches!(c, '\\' | ':' | '<' | '>' | '"' | '|' | '?' | '*')
            || benzer_ayrac_mi(c)
            || gorunmez_mi(c)
    };
    if yol.is_empty() || yol.chars().count() > EN_UZUN_YOL || yol.chars().any(kotu_karakter) {
        return Err(gecersiz("dosya yolu", yol));
    }
    for parca in yol.split('/') {
        let bos_ya_da_nokta = parca.chars().all(|c| c == '.' || c == ' ');
        let kotu_son = parca.ends_with('.') || parca.ends_with(' ');
        let uzun = parca.encode_utf16().count() > EN_UZUN_PARCA;
        if bos_ya_da_nokta || kotu_son || uzun || ayrilmis_ad_mi(parca) {
            return Err(gecersiz("dosya yolu", yol));
        }
    }
    Ok(())
}

/// `^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$`; ayrıca `.`/`..` gibi yalnız noktadan oluşan parçalar reddedilir.
pub fn repo_dogrula(repo: &str) -> Result<(), Hata> {
    let parca_iyi = |p: &str| {
        !p.is_empty()
            && !p.bytes().all(|c| c == b'.')
            && p.bytes().all(|c| c.is_ascii_alphanumeric() || matches!(c, b'_' | b'.' | b'-'))
    };
    match repo.split_once('/') {
        Some((sahip, ad)) if parca_iyi(sahip) && parca_iyi(ad) => Ok(()),
        _ => Err(gecersiz("depo adı", repo)),
    }
}

/// 40 karakterlik küçük harfli onaltılık commit kimliği (git'in yazdığı biçim).
/// Büyük harf kabul edilmez: kayıttaki sha katalogla birebir karşılaştırılır.
pub fn sha_dogrula(sha: &str) -> Result<(), Hata> {
    if sha.len() == 40 && sha.bytes().all(|c| c.is_ascii_digit() || (b'a'..=b'f').contains(&c)) {
        Ok(())
    } else {
        Err(gecersiz("commit kimliği", sha))
    }
}

/// raw.githubusercontent.com adresine eklenecek göreli yolu parça parça yüzde kodlar.
/// `/` ayraç olarak kalır; geri kalan her şey (ayrılmamış `A-Za-z0-9-._~` dışında)
/// kodlanır. Böylece `%2e%2e` (URL ayrıştırıcısı bunu `..` sayar), `#` ve `?`
/// adresi `{repo}/{sha}` dışına taşıyamaz. Girdi önce `goreli_yol_dogrula`dan geçmelidir.
pub fn url_yolu(yol: &str) -> String {
    let mut s = String::with_capacity(yol.len());
    for b in yol.bytes() {
        if b.is_ascii_alphanumeric() || matches!(b, b'-' | b'.' | b'_' | b'~' | b'/') {
            s.push(b as char);
        } else {
            s.push_str(&format!("%{b:02X}"));
        }
    }
    s
}

/// İki bileşen adı dosya sistemine göre aynı mı?
///
/// Windows: NTFS büyük/küçük harf duyarsızdır ama birebir (1:1) bir büyük harf tablosu
/// kullanır. `to_lowercase` bu tabloya uymaz: KELVIN SIGN'ı `k`ya, `İ`yi iki karakterlik
/// `i̇`ye çevirir ve NTFS'in farklı saydığı adları eşitler (yanlış pozitif). Bu yüzden
/// işletim sisteminin kendi tablosunu kullanan `CompareStringOrdinal` çağrılır.
#[cfg(windows)]
fn ad_esit(a: &OsStr, b: &OsStr) -> bool {
    use std::os::windows::ffi::OsStrExt;
    #[link(name = "kernel32")]
    unsafe extern "system" {
        fn CompareStringOrdinal(s1: *const u16, n1: i32, s2: *const u16, n2: i32, buyuk_kucuk_yok: i32) -> i32;
    }
    const CSTR_EQUAL: i32 = 2;
    let a: Vec<u16> = a.encode_wide().collect();
    let b: Vec<u16> = b.encode_wide().collect();
    let (Ok(na), Ok(nb)) = (i32::try_from(a.len()), i32::try_from(b.len())) else {
        return false;
    };
    // SAFETY: işaretçiler, uzunlukları verilen canlı tamponları gösterir.
    unsafe { CompareStringOrdinal(a.as_ptr(), na, b.as_ptr(), nb, 1) == CSTR_EQUAL }
}

#[cfg(not(windows))]
fn ad_esit(a: &OsStr, b: &OsStr) -> bool {
    a == b
}

/// Bileşen anahtarı. Önekler birleştirilir: `\\?\C:` ≡ `C:`, `\\?\UNC\s\p` ≡ `\\s\p`
/// (`canonicalize` `\\?\` önekli yol döndürür). Aygıt ad alanı (`\\.\`) olduğu gibi kalır.
fn bilesen_anahtari(c: &Component) -> OsString {
    if let Component::Prefix(p) = c {
        match p.kind() {
            Prefix::Disk(d) | Prefix::VerbatimDisk(d) => return format!("{}:", d as char).into(),
            Prefix::UNC(s, p) | Prefix::VerbatimUNC(s, p) => {
                let mut o = OsString::from(r"\\");
                o.push(s);
                o.push(r"\");
                o.push(p);
                return o;
            }
            _ => {}
        }
    }
    c.as_os_str().to_os_string()
}

/// Bileşenleri listeler; `..` varsa `None` (bileşen bazlı denetim yanıltılamasın diye).
fn bilesenler(p: &Path) -> Option<Vec<OsString>> {
    let mut v = Vec::new();
    for c in p.components() {
        match c {
            Component::ParentDir => return None,
            Component::CurDir => {}
            _ => v.push(bilesen_anahtari(&c)),
        }
    }
    Some(v)
}

/// `yol`, `kok`un kesin olarak altında mı? Kökün kendisi `false` döner.
/// Her iki yol da mutlak olmalı ve `..` içermemelidir.
///
/// Yalnızca **sözcükseldir**: kök altındaki bir junction/sembolik bağlantı dışarıyı
/// gösterse de `true` döner. Diske yazmadan/silmeden önce `gercek_alt_yol` kullan.
pub fn icinde_mi(kok: &Path, yol: &Path) -> bool {
    if !kok.is_absolute() || !yol.is_absolute() {
        return false;
    }
    match (bilesenler(kok), bilesenler(yol)) {
        (Some(k), Some(y)) => {
            y.len() > k.len() && k.iter().zip(&y).all(|(a, b)| ad_esit(a, b))
        }
        _ => false,
    }
}

/// `yol`un diskteki gerçek karşılığını döndürür; kök altında kaldığını ve kökün
/// **altındaki** hiçbir bileşenin bağlantı (sembolik bağlantı, junction, bağlama noktası)
/// olmadığını garanti eder. Kökün kendisi bağlantı olabilir (kullanıcı `skills`
/// klasörünü başka sürücüye bağlamış olabilir); kök `canonicalize` ile çözülür ve var olmalıdır.
///
/// Henüz var olmayan son bileşenler olduğu gibi eklenir (yeni dosya/klasör yolu).
/// Dönen yol `\\?\` önekli olabilir; diske erişimde doğrudan kullanılabilir.
/// Not: denetim ile kullanım arasında (TOCTOU) bir bağlantı oluşturulabilir; bunun için
/// yazmalar kök dışından görülmeyen geçici bir klasörde yapılıp tek `rename` ile taşınmalıdır.
pub fn gercek_alt_yol(kok: &Path, yol: &Path) -> Result<PathBuf, Hata> {
    let izinsiz = || Hata::IzinsizYol(yol.display().to_string());
    if !icinde_mi(kok, yol) {
        return Err(izinsiz());
    }
    let kok_sayisi = bilesenler(kok).ok_or_else(izinsiz)?.len();
    let gercek_kok = std::fs::canonicalize(kok)?;
    let mut sonuc = gercek_kok.clone();
    let mut var_olabilir = true;
    let altlar = yol.components().filter(|c| !matches!(c, Component::CurDir)).skip(kok_sayisi);
    for c in altlar {
        let Component::Normal(ad) = c else { return Err(izinsiz()) };
        sonuc.push(ad);
        if var_olabilir {
            match std::fs::symlink_metadata(&sonuc) {
                // Windows'ta junction da `is_symlink` sayılır (ad vekili yeniden ayrıştırma noktası).
                Ok(m) if m.file_type().is_symlink() => return Err(izinsiz()),
                Ok(_) => {}
                Err(e) if e.kind() == std::io::ErrorKind::NotFound => var_olabilir = false,
                Err(e) => return Err(e.into()),
            }
        }
    }
    if !icinde_mi(&gercek_kok, &sonuc) {
        return Err(izinsiz());
    }
    Ok(sonuc)
}

#[cfg(test)]
mod testler {
    use super::*;

    #[test]
    fn skill_id() {
        assert!(skill_id_dogrula("pdf-ustasi").is_ok());
        assert!(skill_id_dogrula("a").is_ok());
        assert!(skill_id_dogrula("0x").is_ok());
        assert!(skill_id_dogrula(&"a".repeat(64)).is_ok());
        for kotu in ["Pdf", "-a", "a/b", "", "a_b", "a.b", "pdf ustasi", "çiçek"] {
            assert!(skill_id_dogrula(kotu).is_err(), "{kotu:?} reddedilmeliydi");
        }
        assert!(skill_id_dogrula(&"a".repeat(65)).is_err());
    }

    #[test]
    fn goreli_yol() {
        for iyi in ["SKILL.md", "scripts/lib/b.py", "a/.gitkeep", "Türkçe dosya.md", "a..b/c"] {
            assert!(goreli_yol_dogrula(iyi).is_ok(), "{iyi:?} geçmeliydi");
        }
        for kotu in [
            "../x", "a/../../x", "..", ".", "/etc", "C:/x", "C:x", "a\\b", "", "a//b", "a/",
            "a/./b", "a/ /b", "a/.. /b", "a:b", "a<b", "a>b", "a\"b", "a|b", "a?b", "a*b",
            "a\u{0}b", "a\nb", "a\u{1f}b", "a\u{7f}b",
        ] {
            assert!(goreli_yol_dogrula(kotu).is_err(), "{kotu:?} reddedilmeliydi");
        }
    }

    #[test]
    fn goreli_yol_ayrilmis_aygit_adlari() {
        for kotu in [
            "CON", "con", "PRN", "aux", "NUL", "nul.txt", "con.txt", "a/CON/b", "COM1", "com9.log",
            "LPT1", "lpt9", "Con.tar.gz", "CONIN$", "conout$", "COM\u{b9}", "nul .txt",
        ] {
            assert!(goreli_yol_dogrula(kotu).is_err(), "{kotu:?} reddedilmeliydi");
        }
        for iyi in ["console.md", "connect/a.py", "com10", "lpt", "nul_degil.txt", "auxiliary"] {
            assert!(goreli_yol_dogrula(iyi).is_ok(), "{iyi:?} geçmeliydi");
        }
    }

    #[test]
    fn goreli_yol_sonu_nokta_ya_da_bosluk() {
        for kotu in ["a.", "a ", "dir./x", "dir /x", "x/b.md.", "x/b.md "] {
            assert!(goreli_yol_dogrula(kotu).is_err(), "{kotu:?} reddedilmeliydi");
        }
        assert!(goreli_yol_dogrula(" a/b").is_ok());
    }

    #[test]
    fn repo_ve_sha() {
        assert!(repo_dogrula("anthropics/skills").is_ok());
        assert!(repo_dogrula("A_b.c-d/e.f_G-1").is_ok());
        for kotu in ["a/b/c", "a", "/b", "a/", "", "a b/c", "a/b?x", "../x", "a/..", "./b"] {
            assert!(repo_dogrula(kotu).is_err(), "{kotu:?} reddedilmeliydi");
        }
        assert!(sha_dogrula("0123456789abcdef0123456789abcdef01234567").is_ok());
        assert!(sha_dogrula("main").is_err());
        assert!(sha_dogrula("0123456789abcdef0123456789abcdef0123456").is_err());
        assert!(sha_dogrula("0123456789abcdef0123456789abcdef012345678").is_err());
        assert!(sha_dogrula("g123456789abcdef0123456789abcdef01234567").is_err());
    }

    #[test]
    fn icinde_mi() {
        let kok = Path::new(r"C:\k\skills");
        assert!(super::icinde_mi(kok, Path::new(r"C:\k\skills\pdf")));
        assert!(super::icinde_mi(kok, Path::new(r"C:\k\skills\pdf\scripts\a.py")));
        assert!(!super::icinde_mi(kok, Path::new(r"C:\k\skills2")));
        assert!(!super::icinde_mi(kok, Path::new(r"C:\k\skills2\pdf")));
        assert!(!super::icinde_mi(kok, Path::new(r"C:\k\skills\..\x")));
        assert!(!super::icinde_mi(kok, Path::new(r"C:\k\skills\pdf\..\..\x")));
        assert!(!super::icinde_mi(kok, Path::new(r"C:\k")));
        assert!(!super::icinde_mi(kok, Path::new(r"D:\k\skills\pdf")));
        assert!(!super::icinde_mi(kok, Path::new(r"pdf")));
        // Kökün kendisi "içinde" sayılmaz: kökü silmek/üzerine yazmak engellenir.
        assert!(!super::icinde_mi(kok, kok));
        assert!(!super::icinde_mi(Path::new(r"C:\k\..\skills"), Path::new(r"C:\skills\pdf")));
    }

    #[test]
    fn skill_id_ayrilmis_aygit_adi() {
        // `kok/con`, `veri/zip/nul.zip` gibi yollar Windows'ta aygıta gider.
        for kotu in ["con", "prn", "aux", "nul", "com1", "com0", "lpt9"] {
            assert!(skill_id_dogrula(kotu).is_err(), "{kotu:?} reddedilmeliydi");
        }
        for iyi in ["con-x", "console", "com10", "lpt", "nul2x"] {
            assert!(skill_id_dogrula(iyi).is_ok(), "{iyi:?} geçmeliydi");
        }
    }

    #[test]
    fn sha_yalniz_kucuk_harf() {
        // Git ve GitHub sha'yı küçük harfle yazar; kayıt karşılaştırması da birebir yapılır.
        assert!(sha_dogrula("0123456789ABCDEF0123456789ABCDEF01234567").is_err());
        assert!(sha_dogrula("0123456789abcdef0123456789abcdef0123456A").is_err());
    }

    #[test]
    fn goreli_yol_benzer_ayraclar_ve_gorunmez_karakterler() {
        // Unicode→ANSI "best-fit" dönüşümünde `/`, `\`, `:`, `.` olabilen karakterler
        // ve adı gizleyen biçim karakterleri (zip'i açan başka araçlar için).
        for kotu in [
            "a\u{2215}b", "a\u{2216}b", "a\u{2044}b", "a\u{ff0f}b", "a\u{ff3c}b", "a\u{fe68}b",
            "a\u{ff1a}b", "a\u{a789}b", "a\u{2236}b", "a\u{ff0e}\u{ff0e}/b", "a\u{00a5}b", "a\u{20a9}b",
            "a\u{202e}dm.b", "a\u{200b}b", "a\u{feff}b", "a\u{2066}b", "a\u{00ad}b",
        ] {
            assert!(goreli_yol_dogrula(kotu).is_err(), "{kotu:?} reddedilmeliydi");
        }
        // NTFS alternatif veri akışı.
        for kotu in ["a:b", "SKILL.md::$DATA", "a/b:z"] {
            assert!(goreli_yol_dogrula(kotu).is_err(), "{kotu:?} reddedilmeliydi");
        }
        for iyi in ["çğıİöşü/ÇĞIÖŞÜ.md", "日本語.md", "C#.md", "100%.md", "a~b/x"] {
            assert!(goreli_yol_dogrula(iyi).is_ok(), "{iyi:?} geçmeliydi");
        }
    }

    #[test]
    fn goreli_yol_uzunluk() {
        assert!(goreli_yol_dogrula(&"a".repeat(255)).is_ok());
        assert!(goreli_yol_dogrula(&"a".repeat(256)).is_err());
        // 255 UTF-16 birimi: "ğ" bir birim, "😀" iki birim.
        assert!(goreli_yol_dogrula(&"ğ".repeat(255)).is_ok());
        assert!(goreli_yol_dogrula(&"😀".repeat(128)).is_err());
        let derin = vec!["abcdefghi"; 120].join("/"); // 1199 karakter
        assert!(goreli_yol_dogrula(&derin).is_err());
    }

    #[test]
    fn url_yolu_parcalari_kodlanir() {
        assert_eq!(url_yolu("skills/pdf/scripts/a.py"), "skills/pdf/scripts/a.py");
        assert_eq!(url_yolu("Türkçe dosya.md"), "T%C3%BCrk%C3%A7e%20dosya.md");
        // `%2e%2e` URL ayrıştırıcısında `..` sayılır; `#` ve `?` yolu keser.
        assert_eq!(url_yolu("a/%2e%2e/b"), "a/%252e%252e/b");
        assert_eq!(url_yolu("C#.md"), "C%23.md");
        assert_eq!(url_yolu("a;b&c=d+e"), "a%3Bb%26c%3Dd%2Be");
        assert_eq!(url_yolu("a-b_c.d~e"), "a-b_c.d~e");
    }

    #[test]
    fn icinde_mi_sondaki_ayrac_ve_nokta() {
        let kok = Path::new(r"C:\k\skills\");
        assert!(super::icinde_mi(kok, Path::new(r"C:\k\skills\pdf\")));
        assert!(super::icinde_mi(Path::new(r"C:\k\.\skills"), Path::new(r"C:\k\skills\.\pdf")));
        assert!(!super::icinde_mi(kok, Path::new(r"C:\k\skills\.")));
    }

    #[cfg(windows)]
    #[test]
    fn icinde_mi_unicode_harf_esleme_ntfs_gibi() {
        // NTFS basit bir büyük harf tablosu kullanır: aşağıdakiler FARKLI adlardır.
        // `to_lowercase` bunları eşitliyordu (yanlış pozitif).
        let kelvin = "C:\\\u{212a}\\skills"; // KELVIN SIGN → to_lowercase "k"
        assert!(!super::icinde_mi(Path::new(r"C:\k\skills"), Path::new(&format!("{kelvin}\\pdf"))));
        assert!(!super::icinde_mi(Path::new(kelvin), Path::new(r"C:\k\skills\pdf")));
        // "İ".to_lowercase() == "i\u{307}"
        assert!(!super::icinde_mi(
            Path::new("C:\\i\u{307}\\skills"),
            Path::new("C:\\\u{130}\\skills\\pdf")
        ));
        assert!(!super::icinde_mi(Path::new(r"C:\İ\skills"), Path::new(r"C:\i\skills\pdf")));
        assert!(!super::icinde_mi(Path::new(r"C:\ı\skills"), Path::new(r"C:\I\skills\pdf")));
        // Basit eşlemesi olan harfler eşit kalır.
        assert!(super::icinde_mi(Path::new(r"C:\ğüşöç\skills"), Path::new(r"C:\ĞÜŞÖÇ\SKILLS\pdf")));
    }

    #[cfg(windows)]
    #[test]
    fn icinde_mi_onekler() {
        // `\\?\C:` ile `C:` aynı sürücüdür (canonicalize `\\?\` önekli döndürür).
        assert!(super::icinde_mi(Path::new(r"C:\k\skills"), Path::new(r"\\?\C:\k\skills\pdf")));
        assert!(super::icinde_mi(Path::new(r"\\?\c:\k\skills"), Path::new(r"C:\k\skills\pdf")));
        assert!(!super::icinde_mi(Path::new(r"C:\k\skills"), Path::new(r"\\?\C:\k\skills\..\x")));
        assert!(super::icinde_mi(Path::new(r"\\srv\pay\skills"), Path::new(r"\\SRV\pay\skills\pdf")));
        assert!(super::icinde_mi(Path::new(r"\\srv\pay\skills"), Path::new(r"\\?\UNC\srv\pay\skills\pdf")));
        assert!(!super::icinde_mi(Path::new(r"\\srv\pay\skills"), Path::new(r"\\srv\baska\skills\pdf")));
        // Aygıt ad alanı farklı sayılır (yanlış negatif güvenli yöndür).
        assert!(!super::icinde_mi(Path::new(r"C:\k\skills"), Path::new(r"\\.\C:\k\skills\pdf")));
        // Kök göreli ("\x") ya da sürücü göreli ("C:x") yollar mutlak değildir.
        assert!(!super::icinde_mi(Path::new(r"C:\k"), Path::new(r"\k\x")));
        assert!(!super::icinde_mi(Path::new(r"C:\k"), Path::new(r"C:k\x")));
    }

    #[test]
    fn gercek_alt_yol_normal() {
        let t = tempfile::tempdir().unwrap();
        let kok = t.path().join("Ayşe Ç").join("skills");
        std::fs::create_dir_all(kok.join("pdf")).unwrap();
        let y = gercek_alt_yol(&kok, &kok.join("pdf").join("scripts").join("a.py")).unwrap();
        let gk = std::fs::canonicalize(&kok).unwrap();
        assert_eq!(y, gk.join("pdf").join("scripts").join("a.py"));
        assert!(matches!(gercek_alt_yol(&kok, &kok), Err(Hata::IzinsizYol(_))));
        assert!(matches!(gercek_alt_yol(&kok, &t.path().join("x")), Err(Hata::IzinsizYol(_))));
        assert!(matches!(gercek_alt_yol(&kok, &kok.join("..").join("x")), Err(Hata::IzinsizYol(_))));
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
    #[test]
    fn gercek_alt_yol_junction_disari_cikamaz() {
        let t = tempfile::tempdir().unwrap();
        let kok = t.path().join("skills");
        let disari = t.path().join("disari");
        std::fs::create_dir_all(&kok).unwrap();
        std::fs::create_dir_all(&disari).unwrap();
        junction(&kok.join("pdf"), &disari);
        let hedef = kok.join("pdf").join("SKILL.md");
        // Sözcüksel denetim kandırılır...
        assert!(super::icinde_mi(&kok, &hedef));
        // ...gerçek yol denetimi kandırılamaz.
        assert!(matches!(gercek_alt_yol(&kok, &hedef), Err(Hata::IzinsizYol(_))));
        assert!(matches!(gercek_alt_yol(&kok, &kok.join("pdf")), Err(Hata::IzinsizYol(_))));
    }

    #[cfg(windows)]
    #[test]
    fn gercek_alt_yol_kokun_kendisi_baglanti_olabilir() {
        // Kullanıcı `~/.claude/skills` klasörünü başka sürücüye bağlamış olabilir.
        let t = tempfile::tempdir().unwrap();
        let asil = t.path().join("asil");
        std::fs::create_dir_all(&asil).unwrap();
        let kok = t.path().join("skills");
        junction(&kok, &asil);
        let y = gercek_alt_yol(&kok, &kok.join("pdf").join("SKILL.md")).unwrap();
        assert_eq!(y, std::fs::canonicalize(&asil).unwrap().join("pdf").join("SKILL.md"));
    }

    #[test]
    fn gercek_alt_yol_kok_yoksa_hata() {
        let t = tempfile::tempdir().unwrap();
        let kok = t.path().join("yok");
        assert!(gercek_alt_yol(&kok, &kok.join("pdf")).is_err());
    }

    #[cfg(windows)]
    #[test]
    fn icinde_mi_buyuk_kucuk_harf_windows() {
        assert!(super::icinde_mi(Path::new(r"C:\Users\a\skills"), Path::new(r"c:\users\A\Skills\pdf")));
        assert!(super::icinde_mi(
            Path::new(r"C:\Users\Ayşe Çolak\.claude\skills"),
            Path::new(r"c:\users\AYŞE ÇOLAK\.Claude\skills\pdf")
        ));
        assert!(super::icinde_mi(Path::new(r"C:/k/skills"), Path::new(r"C:\k\skills\pdf")));
    }
}
