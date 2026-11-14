//! Claude / Antigravity kurulumlarını algılar ve kurulum hedeflerini belirler.

use crate::hata::Hata;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::{Path, PathBuf};

#[derive(Clone, Copy, PartialEq, Eq, Hash, Debug, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum Hedef {
    Claude,
    ClaudeSohbet,
    Antigravity,
}

#[derive(Serialize, Clone, Debug)]
pub struct AracBilgisi {
    pub ad: String,
    pub hedef: Hedef,
    pub bulundu: bool,
    /// ClaudeSohbet için her zaman `None`.
    pub skill_klasoru: Option<PathBuf>,
    pub not: Option<String>,
}

pub struct Ortam {
    pub ev: PathBuf,
    pub local_app_data: PathBuf,
    pub app_data: PathBuf,
    pub var_mi: Box<dyn Fn(&Path) -> bool>,
    pub path_te_claude: bool,
}

impl Ortam {
    /// Gerçek ortam: ortam değişkenleri + gerçek dosya sistemi + `%SystemRoot%\System32\where.exe claude`.
    /// Bir değişken yoksa yol boş kalır; `var_mi` göreli yolları hep `false` sayar,
    /// böylece çalışma klasöründeki bir `.claude` yanlışlıkla algılanmaz.
    pub fn sistem() -> Self {
        let ortam_yolu = |ad: &str| std::env::var_os(ad).map(PathBuf::from).unwrap_or_default();
        Ortam {
            ev: ortam_yolu("USERPROFILE"),
            local_app_data: ortam_yolu("LOCALAPPDATA"),
            app_data: ortam_yolu("APPDATA"),
            var_mi: Box::new(|p: &Path| p.is_absolute() && p.exists()),
            path_te_claude: path_te_claude_var_mi(),
        }
    }
}

#[cfg(windows)]
fn path_te_claude_var_mi() -> bool {
    use std::os::windows::process::CommandExt;
    use std::process::{Command, Stdio};
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    // Tam yol: çalışma klasörüne ya da PATH'e konmuş sahte bir `where.exe` çalışmasın.
    let Some(where_exe) = std::env::var_os("SystemRoot")
        .map(|k| PathBuf::from(k).join("System32").join("where.exe"))
        .filter(|p| p.is_absolute() && p.is_file())
    else {
        return false;
    };
    Command::new(where_exe)
        .arg("claude")
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .creation_flags(CREATE_NO_WINDOW)
        .status()
        .map(|s| s.success())
        .unwrap_or(false)
}

#[cfg(not(windows))]
fn path_te_claude_var_mi() -> bool {
    false
}

/// Claude Desktop kurulumunun izleri: klasik kurulum (Squirrel), Roaming verisi
/// ve Microsoft Store / MSIX paketi (bu paket Roaming'e değil `Packages` altına yazar).
const DESKTOP_MSIX_PAKETI: &str = "Claude_pzs8sxrjxfjjc";

pub fn tespit_et(o: &Ortam, ayar_yollari: &HashMap<Hedef, PathBuf>) -> Vec<AracBilgisi> {
    let var = |p: &Path| (o.var_mi)(p);
    let claude_klasoru = ayar_yollari
        .get(&Hedef::Claude)
        .cloned()
        .unwrap_or_else(|| o.ev.join(".claude").join("skills"));

    let code_bulundu =
        var(&o.ev.join(".claude")) || o.path_te_claude || ayar_yollari.contains_key(&Hedef::Claude);

    // Ayar yolu Desktop'u "kurulu" yapmaz: sohbet rehberi Desktop'un gerçekten kurulu olmasını ister.
    let desktop_bulundu = var(&o.local_app_data.join("AnthropicClaude"))
        || var(&o.app_data.join("Claude"))
        || var(&o.local_app_data.join("Packages").join(DESKTOP_MSIX_PAKETI));

    let gemini = o.ev.join(".gemini");
    let (ag_bulundu, ag_klasoru) = match ayar_yollari.get(&Hedef::Antigravity) {
        Some(p) => (true, p.clone()),
        None => {
            let programlar = o.local_app_data.join("Programs");
            let bulundu = var(&gemini)
                || var(&programlar.join("Antigravity"))
                || var(&programlar.join("Antigravity IDE"));
            let yeni = gemini.join("config").join("skills");
            let eski = gemini.join("antigravity").join("skills");
            let klasor = if !var(&yeni) && var(&eski) { eski } else { yeni };
            (bulundu, klasor)
        }
    };

    vec![
        AracBilgisi {
            ad: "Claude Code".into(),
            hedef: Hedef::Claude,
            bulundu: code_bulundu,
            skill_klasoru: Some(claude_klasoru.clone()),
            not: None,
        },
        AracBilgisi {
            ad: "Claude Desktop".into(),
            hedef: Hedef::Claude,
            bulundu: desktop_bulundu,
            skill_klasoru: Some(claude_klasoru),
            not: Some("Claude Code ile aynı klasörü kullanır".into()),
        },
        AracBilgisi {
            ad: "Antigravity".into(),
            hedef: Hedef::Antigravity,
            bulundu: ag_bulundu,
            skill_klasoru: Some(ag_klasoru),
            not: None,
        },
        AracBilgisi {
            ad: "Claude Desktop (sohbet)".into(),
            hedef: Hedef::ClaudeSohbet,
            bulundu: desktop_bulundu,
            skill_klasoru: None,
            not: None,
        },
    ]
}

/// Hedefin skill kök klasörü. Sohbet hedefinin klasörü yoktur (rehberli kurulum).
pub fn hedef_koku(h: Hedef, araclar: &[AracBilgisi]) -> Result<PathBuf, Hata> {
    if h == Hedef::ClaudeSohbet {
        return Err(Hata::Gecersiz(
            "Claude Desktop sohbet tarafına doğrudan kurulamaz. Rehberli kurulumu kullan.".into(),
        ));
    }
    let kok = araclar
        .iter()
        .filter(|a| a.hedef == h && a.bulundu)
        .find_map(|a| a.skill_klasoru.clone())
        .ok_or_else(|| Hata::AracYok(hedef_adi(h).into()))?;
    // Ev klasörü okunamadıysa ya da ayardaki yol göreliyse çalışma klasörüne yazılmasın.
    if !kok.is_absolute() {
        return Err(Hata::IzinsizYol(kok.display().to_string()));
    }
    Ok(kok)
}

fn hedef_adi(h: Hedef) -> &'static str {
    match h {
        Hedef::Claude => "Claude",
        Hedef::ClaudeSohbet => "Claude Desktop (sohbet)",
        Hedef::Antigravity => "Antigravity",
    }
}

pub fn klasor_secimi_uyarisi(yol: &Path, o: &Ortam) -> Option<String> {
    let ad_skills = yol
        .file_name()
        .map(|a| a.eq_ignore_ascii_case("skills"))
        .unwrap_or(false);
    let bilinen = [o.ev.join(".claude"), o.ev.join(".gemini")]
        .iter()
        .any(|k| crate::yol::icinde_mi(k, yol));
    if ad_skills || bilinen {
        None
    } else {
        Some("Bu klasör bilinen bir skill klasörüne benzemiyor. Yine de kullanmak istiyor musun?".into())
    }
}

#[cfg(test)]
mod testler {
    use super::*;
    use std::collections::HashSet;

    fn ortam_ev(ev: &str, var_olanlar: &[PathBuf]) -> Ortam {
        let ev = PathBuf::from(ev);
        let kume: HashSet<PathBuf> = var_olanlar.iter().cloned().collect();
        Ortam {
            local_app_data: ev.join("AppData").join("Local"),
            app_data: ev.join("AppData").join("Roaming"),
            ev,
            var_mi: Box::new(move |p| kume.contains(p)),
            path_te_claude: false,
        }
    }

    const EV: &str = r"C:\Users\test";

    fn ev() -> PathBuf {
        PathBuf::from(EV)
    }

    fn lad() -> PathBuf {
        ev().join("AppData").join("Local")
    }

    fn ortam(var_olanlar: &[PathBuf]) -> Ortam {
        ortam_ev(EV, var_olanlar)
    }

    fn bos_ayar() -> HashMap<Hedef, PathBuf> {
        HashMap::new()
    }

    #[test]
    fn tespit_hicbiri() {
        let l = tespit_et(&ortam(&[]), &bos_ayar());
        let adlar: Vec<&str> = l.iter().map(|a| a.ad.as_str()).collect();
        assert_eq!(adlar, ["Claude Code", "Claude Desktop", "Antigravity", "Claude Desktop (sohbet)"]);
        let hedefler: Vec<Hedef> = l.iter().map(|a| a.hedef).collect();
        assert_eq!(hedefler, [Hedef::Claude, Hedef::Claude, Hedef::Antigravity, Hedef::ClaudeSohbet]);
        assert!(l.iter().all(|a| !a.bulundu));
        assert!(l[3].skill_klasoru.is_none());
    }

    #[test]
    fn tespit_claude_code() {
        let l = tespit_et(&ortam(&[ev().join(".claude")]), &bos_ayar());
        assert!(l[0].bulundu);
        assert_eq!(l[0].skill_klasoru.as_deref(), Some(Path::new(r"C:\Users\test\.claude\skills")));
        assert!(!l[1].bulundu && !l[2].bulundu && !l[3].bulundu);
    }

    #[test]
    fn tespit_claude_code_path_te() {
        let mut o = ortam(&[]);
        o.path_te_claude = true;
        let l = tespit_et(&o, &bos_ayar());
        assert!(l[0].bulundu);
        assert!(!l[1].bulundu);
    }

    #[test]
    fn tespit_desktop_ayni_klasor() {
        let l = tespit_et(&ortam(&[lad().join("AnthropicClaude")]), &bos_ayar());
        assert!(!l[0].bulundu);
        assert!(l[1].bulundu);
        assert!(l[3].bulundu);
        assert_eq!(l[1].hedef, Hedef::Claude);
        assert_eq!(l[1].skill_klasoru.as_deref(), Some(Path::new(r"C:\Users\test\.claude\skills")));
        assert!(l[1].not.as_deref().is_some_and(|n| !n.is_empty()));
        assert!(l[3].skill_klasoru.is_none());
    }

    #[test]
    fn tespit_desktop_diger_kurulumlar() {
        // Klasik kurulumun Roaming verisi ve Microsoft Store (MSIX) paketi.
        for yol in [
            ev().join("AppData").join("Roaming").join("Claude"),
            lad().join("Packages").join("Claude_pzs8sxrjxfjjc"),
        ] {
            let l = tespit_et(&ortam(&[yol.clone()]), &bos_ayar());
            assert!(l[1].bulundu && l[3].bulundu, "{yol:?} ile Desktop bulunmalıydı");
        }
    }

    #[test]
    fn tespit_antigravity() {
        let l = tespit_et(&ortam(&[ev().join(".gemini")]), &bos_ayar());
        assert!(l[2].bulundu);
        assert_eq!(
            l[2].skill_klasoru.as_deref(),
            Some(Path::new(r"C:\Users\test\.gemini\config\skills"))
        );
        let l = tespit_et(&ortam(&[lad().join("Programs").join("Antigravity")]), &bos_ayar());
        assert!(l[2].bulundu);
    }

    #[test]
    fn tespit_antigravity_eski_yol() {
        let g = ev().join(".gemini");
        let l = tespit_et(&ortam(&[g.clone(), g.join("antigravity").join("skills")]), &bos_ayar());
        assert!(l[2].bulundu);
        assert_eq!(
            l[2].skill_klasoru.as_deref(),
            Some(Path::new(r"C:\Users\test\.gemini\antigravity\skills"))
        );
        // İkisi de varsa yeni yol kazanır.
        let l = tespit_et(
            &ortam(&[g.clone(), g.join("antigravity").join("skills"), g.join("config").join("skills")]),
            &bos_ayar(),
        );
        assert_eq!(
            l[2].skill_klasoru.as_deref(),
            Some(Path::new(r"C:\Users\test\.gemini\config\skills"))
        );
    }

    #[test]
    fn tespit_ayar_yolu_onceliklidir() {
        let mut ayar = bos_ayar();
        ayar.insert(Hedef::Antigravity, PathBuf::from(r"D:\x\skills"));
        let l = tespit_et(&ortam(&[]), &ayar);
        assert!(l[2].bulundu);
        assert_eq!(l[2].skill_klasoru.as_deref(), Some(Path::new(r"D:\x\skills")));
        assert_eq!(hedef_koku(Hedef::Antigravity, &l).unwrap(), PathBuf::from(r"D:\x\skills"));
    }

    #[test]
    fn tespit_ayar_yolu_claude() {
        let mut ayar = bos_ayar();
        ayar.insert(Hedef::Claude, PathBuf::from(r"E:\c\skills"));
        let l = tespit_et(&ortam(&[]), &ayar);
        assert!(l[0].bulundu);
        assert_eq!(l[0].skill_klasoru.as_deref(), Some(Path::new(r"E:\c\skills")));
        // Desktop kurulu değilse ayar yolu onu "bulundu" yapmaz.
        assert!(!l[1].bulundu && !l[3].bulundu);
        assert_eq!(hedef_koku(Hedef::Claude, &l).unwrap(), PathBuf::from(r"E:\c\skills"));
    }

    #[test]
    fn tespit_turkce_kullanici_adi() {
        let ev = PathBuf::from(r"C:\Users\Ayşe Çolak");
        let l = tespit_et(&ortam_ev(r"C:\Users\Ayşe Çolak", &[ev.join(".claude")]), &bos_ayar());
        assert!(l[0].bulundu);
        let yol = l[0].skill_klasoru.clone().unwrap();
        assert_eq!(yol.to_str().unwrap(), r"C:\Users\Ayşe Çolak\.claude\skills");
        let json = serde_json::to_value(&l[0]).unwrap();
        assert_eq!(json["skill_klasoru"], r"C:\Users\Ayşe Çolak\.claude\skills");
    }

    #[test]
    fn hedef_koku_sohbet_gecersiz() {
        let l = tespit_et(&ortam(&[lad().join("AnthropicClaude")]), &bos_ayar());
        assert!(matches!(hedef_koku(Hedef::ClaudeSohbet, &l), Err(Hata::Gecersiz(_))));
        assert_eq!(hedef_koku(Hedef::Claude, &l).unwrap(), PathBuf::from(r"C:\Users\test\.claude\skills"));
        // Bulunmayan araç için kök yok.
        let h = hedef_koku(Hedef::Antigravity, &l).unwrap_err();
        assert!(matches!(&h, Hata::AracYok(ad) if ad == "Antigravity"), "{h:?}");
        assert!(h.to_string().contains("Antigravity") && h.to_string().contains("Ayarlardan"));
        let y: crate::hata::HataYaniti = h.into();
        assert_eq!(y.tur, "AracYok");
        let l = tespit_et(&ortam(&[]), &bos_ayar());
        assert!(matches!(hedef_koku(Hedef::Claude, &l), Err(Hata::AracYok(ad)) if ad == "Claude"));
    }

    #[test]
    fn hedef_koku_goreli_yol_reddedilir() {
        // USERPROFILE yoksa ev boş kalır; `claude` PATH'te olsa bile göreli kök döndürülmez
        // (yoksa çalışma klasörüne yazılırdı). Ayardaki göreli yol da aynı.
        let mut o = ortam_ev("", &[]);
        o.path_te_claude = true;
        let l = tespit_et(&o, &bos_ayar());
        assert!(l[0].bulundu);
        assert!(matches!(hedef_koku(Hedef::Claude, &l), Err(Hata::IzinsizYol(_))));
        let mut ayar = bos_ayar();
        ayar.insert(Hedef::Antigravity, PathBuf::from(r"x\skills"));
        let l = tespit_et(&ortam(&[]), &ayar);
        assert!(matches!(hedef_koku(Hedef::Antigravity, &l), Err(Hata::IzinsizYol(_))));
    }

    #[test]
    fn klasor_uyarisi() {
        let o = ortam(&[]);
        assert!(klasor_secimi_uyarisi(Path::new(r"C:\a\b"), &o).is_some_and(|u| u.contains("benzemiyor")));
        assert_eq!(klasor_secimi_uyarisi(Path::new(r"C:\a\skills"), &o), None);
        assert_eq!(klasor_secimi_uyarisi(Path::new(r"C:\Users\test\.gemini\baska"), &o), None);
        assert_eq!(klasor_secimi_uyarisi(Path::new(r"C:\Users\test\.claude\x"), &o), None);
    }

    #[test]
    fn hedef_json() {
        assert_eq!(serde_json::to_string(&Hedef::ClaudeSohbet).unwrap(), "\"claude-sohbet\"");
        let mut m = HashMap::new();
        m.insert(Hedef::ClaudeSohbet, PathBuf::from(r"C:\x"));
        m.insert(Hedef::Antigravity, PathBuf::from(r"D:\y"));
        let s = serde_json::to_string(&m).unwrap();
        assert!(s.contains("\"claude-sohbet\":") && s.contains("\"antigravity\":"));
        let geri: HashMap<Hedef, PathBuf> = serde_json::from_str(&s).unwrap();
        assert_eq!(geri, m);
        let geri: HashMap<Hedef, PathBuf> = serde_json::from_str(r#"{"claude":"C:\\k"}"#).unwrap();
        assert_eq!(geri[&Hedef::Claude], PathBuf::from(r"C:\k"));
    }

    #[cfg(windows)]
    #[test]
    fn ortam_sistem_calisir() {
        let o = Ortam::sistem();
        assert!(o.ev.is_absolute());
        let l = tespit_et(&o, &bos_ayar());
        eprintln!("{}", serde_json::to_string_pretty(&l).unwrap());
        assert_eq!(l.len(), 4);
    }
}
