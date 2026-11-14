//! Kurulum kayıtları: `<app_data>/kayitlar.json`.

use crate::araclar::Hedef;
use crate::hata::Hata;
use serde::{Deserialize, Serialize};
use crate::yol::gercek_alt_yol;
use std::fs::{self, OpenOptions};
use std::io::{self, Write};
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

#[derive(Serialize, Deserialize, Clone, PartialEq, Debug)]
#[serde(rename_all = "kebab-case")]
pub enum KayitDurumu {
    Etkin,
    Kapali,
    Rehberli,
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct KurulumKaydi {
    pub skill_id: String,
    pub hedef: Hedef,
    pub sha: String,
    /// RFC3339, UTC (`2026-11-14T10:00:00Z`).
    pub kurulma: String,
    pub durum: KayitDurumu,
}

pub struct KayitDeposu {
    dosya: PathBuf,
}

impl KayitDeposu {
    pub fn yeni(dosya: PathBuf) -> Self {
        KayitDeposu { dosya }
    }

    #[cfg(test)]
    pub fn dosya(&self) -> &Path {
        &self.dosya
    }

    /// Dosya yoksa boş liste. Dosya bozuksa hata döner ve dosyaya dokunulmaz:
    /// kayıtlar sessizce sıfırlanırsa kurulu skill'ler "elle eklenmiş" görünür.
    pub fn yukle(&self) -> Result<Vec<KurulumKaydi>, Hata> {
        let icerik = match fs::read(&self.dosya) {
            Ok(v) => v,
            Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(Vec::new()),
            Err(e) => return Err(e.into()),
        };
        serde_json::from_slice(&icerik).map_err(|e| {
            Hata::Io(format!(
                "kurulum kaydı okunamadı ({}: {e}). Dosya değiştirilmedi; yedekleyip silersen SkillLB kaydı yeniden oluşturur",
                self.dosya.display()
            ))
        })
    }

    /// Önce yanındaki `.tmp` dosyasına yazar, sonra tek `rename` ile yerine koyar;
    /// yarıda kalan bir yazma eski kaydı bozmaz.
    pub fn kaydet(&self, k: &[KurulumKaydi]) -> Result<(), Hata> {
        let json = serde_json::to_vec_pretty(k).map_err(|e| Hata::Io(e.to_string()))?;
        atomik_yaz(&self.dosya, &json)
    }
}

/// `dosya`yı atomik yazar: önce yanındaki `<ad>.tmp`ye (`create_new`), sonra tek `rename`.
/// Üst klasör mutlak olmalıdır (yoksa oluşturulur); dosya ya da `.tmp` bir bağlantıysa
/// (dışarıyı gösterebilir) yazılmaz (`gercek_alt_yol`).
pub fn atomik_yaz(dosya: &Path, icerik: &[u8]) -> Result<(), Hata> {
    // Komutlar paralel çalışır (ör. `ayarlari_kaydet` iki kez, `katalog_yukle` iki kez):
    // ortak `.tmp` adı üzerinde yarışmasınlar. En içteki kilit olduğu için kilitlenme olmaz.
    static YAZMA_KILIDI: std::sync::Mutex<()> = std::sync::Mutex::new(());
    let _k = YAZMA_KILIDI.lock().unwrap_or_else(|e| e.into_inner());
    let izinsiz = || Hata::IzinsizYol(dosya.display().to_string());
    let klasor = dosya.parent().filter(|p| p.is_absolute()).ok_or_else(izinsiz)?;
    let mut tmp_ad = dosya.file_name().ok_or_else(izinsiz)?.to_os_string();
    tmp_ad.push(".tmp");
    fs::create_dir_all(klasor)?;
    let tmp = gercek_alt_yol(klasor, &klasor.join(tmp_ad))?;
    let gercek = gercek_alt_yol(klasor, dosya)?;
    match fs::remove_file(&tmp) {
        Ok(()) => {}
        Err(e) if e.kind() == io::ErrorKind::NotFound => {}
        Err(e) => return Err(e.into()),
    }
    let sonuc = (|| -> io::Result<()> {
        let mut f = OpenOptions::new().write(true).create_new(true).open(&tmp)?;
        f.write_all(icerik)?;
        f.sync_all()?;
        drop(f);
        fs::rename(&tmp, &gercek)
    })();
    if let Err(e) = sonuc {
        let _ = fs::remove_file(&tmp);
        return Err(e.into());
    }
    Ok(())
}

/// Unix zamanını (saniye) RFC3339 UTC biçiminde yazar: `2026-11-14T10:00:00Z`.
pub fn rfc3339(saniye: u64) -> String {
    let gun = (saniye / 86_400) as i64;
    let kalan = saniye % 86_400;
    let (y, a, g) = takvim_gunu(gun);
    format!("{y:04}-{a:02}-{g:02}T{:02}:{:02}:{:02}Z", kalan / 3600, kalan % 3600 / 60, kalan % 60)
}

pub fn simdi_rfc3339() -> String {
    let s = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0);
    rfc3339(s)
}

/// 1970-01-01'den bu yana gün sayısı → (yıl, ay, gün). Howard Hinnant'ın `civil_from_days` algoritması.
fn takvim_gunu(z: i64) -> (i64, u32, u32) {
    let z = z + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z.rem_euclid(146_097);
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let gun = doy - (153 * mp + 2) / 5 + 1;
    let ay = if mp < 10 { mp + 3 } else { mp - 9 };
    let yil = yoe + era * 400 + if ay <= 2 { 1 } else { 0 };
    (yil, ay as u32, gun as u32)
}

#[cfg(test)]
mod testler {
    use super::*;

    fn kayit(id: &str) -> KurulumKaydi {
        KurulumKaydi {
            skill_id: id.into(),
            hedef: Hedef::Claude,
            sha: "a".repeat(40),
            kurulma: "2026-11-14T10:00:00Z".into(),
            durum: KayitDurumu::Etkin,
        }
    }

    #[test]
    fn kayit_yoksa_bos() {
        let t = tempfile::tempdir().unwrap();
        let d = KayitDeposu::yeni(t.path().join("veri").join("kayitlar.json"));
        assert_eq!(d.yukle().unwrap(), vec![]);
    }

    #[test]
    fn kayit_kaydet_yukle_gidis_donus() {
        let t = tempfile::tempdir().unwrap();
        let d = KayitDeposu::yeni(t.path().join("Ayşe Ç").join("kayitlar.json"));
        let mut k2 = kayit("pdf");
        k2.hedef = Hedef::ClaudeSohbet;
        k2.durum = KayitDurumu::Rehberli;
        let liste = vec![kayit("docx"), k2];
        d.kaydet(&liste).unwrap();
        assert_eq!(d.yukle().unwrap(), liste);
        // İkinci kayıt öncekini değiştirir, geride .tmp kalmaz.
        d.kaydet(&liste[..1]).unwrap();
        assert_eq!(d.yukle().unwrap(), liste[..1].to_vec());
        let adlar: Vec<_> = std::fs::read_dir(t.path().join("Ayşe Ç"))
            .unwrap()
            .map(|e| e.unwrap().file_name().into_string().unwrap())
            .collect();
        assert_eq!(adlar, vec!["kayitlar.json"]);
        let json = std::fs::read_to_string(d.dosya()).unwrap();
        assert!(json.contains("\"etkin\"") && json.contains("\"claude\""));
    }

    #[test]
    fn kayit_bozuksa_hata_verir_sifirlamaz() {
        let t = tempfile::tempdir().unwrap();
        let yol = t.path().join("kayitlar.json");
        std::fs::write(&yol, "{bozuk").unwrap();
        let d = KayitDeposu::yeni(yol.clone());
        assert!(matches!(d.yukle(), Err(Hata::Io(_)) | Err(Hata::Gecersiz(_))));
        assert_eq!(std::fs::read_to_string(&yol).unwrap(), "{bozuk");
    }

    #[test]
    fn kayit_kaydet_onceki_tmp_yi_ezmeden_temizler() {
        // Yarım kalmış bir .tmp (ör. çökme) kaydı engellememeli.
        let t = tempfile::tempdir().unwrap();
        std::fs::write(t.path().join("kayitlar.json.tmp"), "yarım").unwrap();
        let d = KayitDeposu::yeni(t.path().join("kayitlar.json"));
        d.kaydet(&[kayit("pdf")]).unwrap();
        assert_eq!(d.yukle().unwrap().len(), 1);
        assert!(!t.path().join("kayitlar.json.tmp").exists());
    }

    #[test]
    fn atomik_yaz_eszamanli_yazimlar_bozulmaz() {
        // ayarlari_kaydet ve katalog_yukle paralel çağrılabilir; ortak .tmp adı yarışmamalı.
        let t = tempfile::tempdir().unwrap();
        let dosya = std::sync::Arc::new(t.path().join("ayarlar.json"));
        let isler: Vec<_> = (0..8)
            .map(|n| {
                let dosya = dosya.clone();
                std::thread::spawn(move || {
                    for j in 0..40 {
                        atomik_yaz(&dosya, format!("{{\"n\":{n},\"j\":{j}}}").as_bytes()).unwrap();
                    }
                })
            })
            .collect();
        for i in isler {
            i.join().unwrap();
        }
        let v: serde_json::Value = serde_json::from_slice(&std::fs::read(&*dosya).unwrap()).unwrap();
        assert_eq!(v["j"], 39);
        assert!(!t.path().join("ayarlar.json.tmp").exists());
    }

    #[test]
    fn kayit_goreli_yol_reddedilir() {
        let d = KayitDeposu::yeni(PathBuf::from("goreli").join("kayitlar.json"));
        assert!(matches!(d.kaydet(&[]), Err(Hata::IzinsizYol(_))));
    }

    #[test]
    fn rfc3339_bicimi() {
        assert_eq!(rfc3339(0), "1970-01-01T00:00:00Z");
        assert_eq!(rfc3339(951_782_400), "2000-02-29T00:00:00Z");
        assert_eq!(rfc3339(1_700_000_000), "2023-11-14T22:13:20Z");
        assert_eq!(rfc3339(4_102_444_799), "2099-12-31T23:59:59Z");
        let s = simdi_rfc3339();
        assert_eq!(s.len(), 20);
        assert!(s.ends_with('Z') && s.as_bytes()[10] == b'T');
    }
}
