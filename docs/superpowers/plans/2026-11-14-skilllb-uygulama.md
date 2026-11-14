# SkillLB Uygulama — Yapım Planı (Plan 2 / 2)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Windows için tek exe olarak dağıtılan bir Tauri masaüstü uygulaması. Claude ve Antigravity kurulumlarını bulur, katalogdaki skill'leri vitrinde gösterir ve tek tıkla kurar, günceller, kaldırır, kapatır. Claude Desktop'ın sohbet tarafı için rehberli kurulum sunar.

**Architecture:** Dosya ve ağ işlerinin hepsi Rust tarafında yapılır (`src-tauri/src/*`). Arayüz yalnızca tipli Tauri komutlarını çağırır, dosya sistemi eklentisi kullanılmaz. Rust tarafı yalnızca izinli köklere yazar: algılanan ya da seçilen skill klasörleri ve uygulama veri klasörü. Arayüz React ile yazılır, durum zustand'da tutulur, ekranlar arası geçiş için `useEkran()` adında basit bir yığın kullanılır. Saf mantık (`src/lib/*`) vitest ile, Rust tarafı `cargo test` ile test edilir.

**Tech Stack:** Tauri 2, Rust (stable, MSVC), reqwest 0.12 (blocking, rustls), serde, zip 2, thiserror, tempfile (dev), React 18, TypeScript 5, Vite 5, zustand 4, react-markdown 9, @tauri-apps/api 2, @tauri-apps/plugin-dialog 2, @tauri-apps/plugin-opener 2, @fontsource/inter, @fontsource/space-grotesk, vitest 2, @testing-library/react, jsdom.

**Spec:** `docs/superpowers/specs/2026-11-14-skilllb-design.md` · Ekran taslakları: `docs/superpowers/specs/skilllb-taslak.html` · **Ön koşul:** Plan 1 (katalog). Task 1'deki `sema.ts` dosyası buraya kopyalanır.

## Global Constraints

- Hedef platform Windows 10/11 x64. Tek installer exe NSIS ile üretilir (`bundle.targets: ["nsis"]`). `identifier: "io.github.csynemes1s.skilllb"`, `productName: "SkillLB"`.
- Katalog adresi sabittir: `https://csynemes1s.github.io/skilllb-katalog/catalog.json`. Skill dosyaları **yalnızca** `https://raw.githubusercontent.com/{repo}/{sha}/{yol}/{dosya}` adresinden indirilir. URL'yi Rust kurar, arayüz URL vermez.
- Uygulama yalnızca şu yerlere yazar: (a) `Hedef` köklerinin altındaki `<skillId>` klasörleri, (b) uygulama veri klasörü (`app_data_dir`). Başka her yol `Hata::IzinsizYol` döndürür.
- skillId deseni: `^[a-z0-9][a-z0-9-]{0,63}$`; Windows aygıt adları (`con`, `prn`, `aux`, `nul`, `com0-9`, `lpt0-9`) da reddedilir. Dosya yollarında şunlar reddedilir: `..`, mutlak yol, sürücü harfi, `\`, `:`, Windows'ta geçersiz karakterler `<>"|?*`, denetim karakterleri, boş parçalar ve yalnızca nokta ya da boşluktan oluşan parçalar.
- Katalog şeması bilinmeyen alanları ve bilinmeyen kategorileri hata vermeden kabul eder: alanlar atılır, kategori `diger` sayılır. Böylece kataloğa sonradan eklenen bir şey eski uygulama sürümlerini bozmaz.
- Kullanıcıya görünen bütün metinler `src/i18n/tr.ts` dosyasında durur. Bileşenlerde metin sabiti yazılmaz.
- Görsel kimlik taslaklardan gelir: vurgu rengi `#e2672f` (koyu temada `#f0804a`), başlık yazı tipi Space Grotesk, gövde yazı tipi Inter (fontsource ile pakete gömülü). Açık ve koyu tema `prefers-color-scheme` ile seçilir.
- Claude ya da Anthropic logosu kullanılmaz. README'de resmi bağ olmadığı notu yer alır.
- Hata mesajları "ne oldu + ne yapmalı" biçiminde yazılır.

## Review Focus

1. **Kullanıcı adında Türkçe karakter ve boşluk** (ör. `C:\Users\Ayşe Çolak`): algılama, kurulum, zip ve klasör açma işlemleri bozulmamalı. (Task 2 `tespit_turkce_kullanici_adi`, Task 3 `kur_turkce_yol`)
2. **Hedefte aynı adlı, uygulamanın kurmadığı bir klasör var:** Kur sessizce üzerine yazmamalı, arayüz onay istemeli. (Task 3 `kur_yabanci_klasore_yazmaz`, Task 9 onay akışı)
3. **İndirme yarıda kesilirse:** Yarım kurulmuş bir klasör kalmamalı, güncellemede eski sürüm sağlam kalmalı. (Task 3 `kur_yarida_kalirsa_iz_birakmaz`, `guncelle_hata_eskiyi_korur`)
4. **Katalog ilk açılışta indirilemezse ve önbellek de yoksa:** Ekran boş kalmamalı. "İnternet yok…" mesajı ve "Tekrar dene" düğmesi çıkmalı. Önbellek varsa o gösterilmeli ve "çevrimdışı" şeridi görünmeli. (Task 4 `katalog_onbellek_yok_hata`, Task 7 test)
5. **Claude ya da Antigravity açıkken dosya kilitli olursa** (Windows'ta erişim reddi): Güncelleme ve kaldırma "Claude/Antigravity açıksa kapatıp tekrar dene" mesajını vermeli, kayıt dosyası bozulmamalı. (Task 3 `hata_izin_reddi_mesaji`)

---

### Task 0: Araçlar ve iskelet

**Files:**
- Create: `package.json`, `vite.config.ts`, `tsconfig.json`, `index.html`, `src/main.tsx`, `src-tauri/**` (create-tauri-app çıktısı), `.gitignore` (`node_modules`, `dist`, `src-tauri/target`, `katalog/`, `.superpowers/`)

- [ ] **Step 1:** Rust bu makinede kurulu değil. Kullanıcıya şunu söyle: `winget install Rustlang.Rustup` ve "Visual Studio Build Tools 2022 — Desktop development with C++" (`winget install Microsoft.VisualStudio.2022.BuildTools --override "--add Microsoft.VisualStudio.Workload.VCTools --includeRecommended --passive"`) gerekiyor. Kurulumlar yönetici onayı istediği için kullanıcının onayını al. Doğrulama: `cargo --version` bir sürüm yazdırmalı.
- [ ] **Step 2:** Proje kökünde `git init`. `npm create tauri-app@latest .` komutunu şu seçeneklerle çalıştır: TypeScript, npm, React. Klasörde `docs/` bulunduğu için gerekirse önce geçici bir klasörde oluşturup dosyaları köke taşı.
- [ ] **Step 3:** Bağımlılıklar: `npm i zustand@4 react-markdown@9 zod@3 @tauri-apps/plugin-dialog@2 @tauri-apps/plugin-opener@2 @fontsource/inter @fontsource/space-grotesk` ve `npm i -D vitest@2 @testing-library/react jsdom`. `src-tauri` içinde: `cargo add reqwest --features blocking,rustls-tls --no-default-features`, `cargo add serde --features derive`, `cargo add serde_json thiserror zip tauri-plugin-dialog tauri-plugin-opener`, `cargo add --dev tempfile`.
- [ ] **Step 4:** `tauri.conf.json` ayarları: `productName`, `identifier`, pencere (1180×760, en küçük boyut 900×600, başlık "SkillLB"), `bundle.targets: ["nsis"]`. `capabilities/default.json` yalnızca şu izinleri içerir: `core:default`, `dialog:allow-open`, `opener:allow-reveal-item-in-dir`, `opener:allow-open-url`.
- [ ] **Step 5:** Doğrulama: `npm run tauri dev` komutuyla pencere açılmalı. `cargo test --manifest-path src-tauri/Cargo.toml` ve `npx vitest run` (0 test) hatasız bitmeli.
- [ ] **Step 6:** Commit: `chore: tauri + react iskeleti`

### Task 1: Yol güvenliği ve hata tipi (Rust)

**Files:**
- Create: `src-tauri/src/hata.rs`, `src-tauri/src/yol.rs`
- Test: aynı dosyalarda `#[cfg(test)]`

**Interfaces:**
- Produces:

```rust
#[derive(Debug, thiserror::Error, serde::Serialize)]
#[serde(tag = "tur", content = "detay")]
pub enum Hata {
  #[error("İnternet bağlantısı yok ya da GitHub'a ulaşılamadı. Bağlantını kontrol edip tekrar dene.")] Ag(String),
  #[error("Bu klasöre yazılamadı: {0}. Claude veya Antigravity açıksa kapatıp tekrar dene.")] IzinReddi(String),
  #[error("Uygulama bu yola yazamaz: {0}")] IzinsizYol(String),
  #[error("Geçersiz skill bilgisi: {0}")] Gecersiz(String),
  #[error("Bu adda bir klasör zaten var ve SkillLB tarafından kurulmamış: {0}")] HedefDolu(String),
  #[error("Bu araç bu bilgisayarda bulunamadı: {0}. Ayarlardan klasörünü gösterebilirsin.")] AracYok(String),
  #[error("Dosya hatası: {0}")] Io(String),
}
impl From<std::io::Error> for Hata { /* PermissionDenied → IzinReddi, diğerleri → Io */ }
pub fn skill_id_dogrula(id: &str) -> Result<(), Hata>;
pub fn goreli_yol_dogrula(yol: &str) -> Result<(), Hata>;          // "scripts/a.py" geçer
pub fn repo_dogrula(repo: &str) -> Result<(), Hata>;               // ^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$
pub fn sha_dogrula(sha: &str) -> Result<(), Hata>;                 // 40 küçük harf hex
pub fn icinde_mi(kok: &std::path::Path, yol: &std::path::Path) -> bool;  // bileşen bazlı, ".." içermeden; yalnız sözcüksel
pub fn gercek_alt_yol(kok: &Path, yol: &Path) -> Result<PathBuf, Hata>;  // canonicalize + kök altında bağlantı (junction/symlink) yok
pub fn url_yolu(yol: &str) -> String;                              // URL için parça parça yüzde kodlama, '/' kalır
```
- Komutlar hataları `Hata` nesnesi olarak döndürür. Arayüz bu nesneyi `{tur, detay}` biçiminde alır, metin `mesaj` alanına `to_string()` ile yazılır. Bunun için `Hata` için ayrıca `HataYaniti { tur, mesaj }` dönüşümü yazılır ve komutlar `Result<T, HataYaniti>` döndürür.

- [ ] **Step 1: Başarısız testleri yaz:**
  - `skill_id`: `"pdf-ustasi"` geçer. `"Pdf"`, `"-a"`, `"a/b"`, `""` ve 65 karakterlik bir id reddedilir.
  - `goreli_yol`: `"SKILL.md"` ve `"scripts/lib/b.py"` geçer. `"../x"`, `"a/../../x"`, `"/etc"`, `"C:/x"`, `"a\\b"` ve `""` reddedilir.
  - `repo_ve_sha`: `"anthropics/skills"` geçer, `"a/b/c"` reddedilir. 40 hex karakterlik sha geçer, `"main"` reddedilir.
  - `icinde_mi`: `C:\k\skills` kökü için `C:\k\skills\pdf` true döner. `C:\k\skills2` false döner. `C:\k\skills\..\x` false döner.
  - `hata_izin_reddi_mesaji`: `io::ErrorKind::PermissionDenied` hatası `Hata::IzinReddi` olur ve mesajında `"kapatıp tekrar dene"` geçer.
- [ ] **Step 2:** `cargo test` çalıştır. Beklenen: FAIL.
- [ ] **Step 3:** Fonksiyonları yaz. Regex crate'i ekleme, desenleri karakter kontrolüyle uygula.
- [ ] **Step 4:** `cargo test` çalıştır. Beklenen: PASS.
- [ ] **Step 5:** Commit: `feat: yol güvenliği ve hata tipi`

### Task 2: Araç algılama ve hedefler (Rust)

**Files:**
- Create: `src-tauri/src/araclar.rs`
- Test: aynı dosyada

**Interfaces:**
- Consumes: Task 1.
- Produces:

```rust
#[derive(Clone, Copy, PartialEq, Eq, Hash, Debug, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum Hedef { Claude, ClaudeSohbet, Antigravity }
#[derive(Serialize, Clone)]
pub struct AracBilgisi { pub ad: String, pub hedef: Hedef, pub bulundu: bool,
  pub skill_klasoru: Option<PathBuf>, pub not: Option<String> }   // ClaudeSohbet için skill_klasoru None
pub struct Ortam { pub ev: PathBuf, pub local_app_data: PathBuf, pub app_data: PathBuf,
  pub var_mi: Box<dyn Fn(&Path) -> bool>, pub path_te_claude: bool }
pub fn tespit_et(o: &Ortam, ayar_yollari: &HashMap<Hedef, PathBuf>) -> Vec<AracBilgisi>;
pub fn hedef_koku(h: Hedef, araclar: &[AracBilgisi]) -> Result<PathBuf, Hata>;   // ClaudeSohbet → Gecersiz, bulunamadı → AracYok, göreli kök → IzinsizYol
pub fn klasor_secimi_uyarisi(yol: &Path, o: &Ortam) -> Option<String>;
```
- Döndürülen liste sırasıyla 4 satırdan oluşur: "Claude Code", "Claude Desktop", "Antigravity", "Claude Desktop (sohbet)".
  - **Claude Code:** `ev/.claude` klasörü varsa ya da `path_te_claude` true ise bulundu sayılır. Skill klasörü `ev/.claude/skills` olur.
  - **Claude Desktop:** `local_app_data/AnthropicClaude` ya da `app_data/Claude` varsa bulundu sayılır. Hedefi `Claude` olur, skill klasörü aynı `ev/.claude/skills` olur, `not` alanına "Claude Code ile aynı klasörü kullanır" yazılır.
  - **Antigravity:** `ev/.gemini` ya da `local_app_data/Programs/Antigravity` varsa bulundu sayılır. Skill klasörü normalde `ev/.gemini/config/skills` olur. Bu klasör yoksa ama `ev/.gemini/antigravity/skills` varsa eski yol kullanılır.
  - **Claude Desktop (sohbet):** Desktop bulunduysa bulundu sayılır, skill klasörü `None` olur.
  - `ayar_yollari` içinde bir hedef için yol varsa algılanan yolun yerine o kullanılır ve araç bulundu sayılır.
- `klasor_secimi_uyarisi`: Klasör adı `skills` değilse ve klasör `ev/.claude` ile `ev/.gemini` altında da değilse şu uyarıyı döndürür: `"Bu klasör bilinen bir skill klasörüne benzemiyor. Yine de kullanmak istiyor musun?"`.
- Gerçek `Ortam` değeri `Ortam::sistem()` ile oluşturulur: `dirs` yerine `std::env::var_os("USERPROFILE"/"LOCALAPPDATA"/"APPDATA")` okunur, `path_te_claude` değeri `where.exe claude` komutunun çıkış koduyla belirlenir.
- **Builder notu:** Claude Desktop ve Antigravity kurulum klasörlerini bu makinede gerçekten kontrol et. Yollar farklıysa listeyi düzelt ve tasarım belgesindeki §5.3 tablosunu güncelle.

- [ ] **Step 1: Başarısız testleri yaz** (`var_mi` bir `HashSet` üzerinden sahtelenir):
  - `tespit_hicbiri`: Hiçbir klasör yoksa 4 satırın hepsinde `bulundu == false` olur.
  - `tespit_claude_code`: Yalnızca `.claude` varsa Claude Code bulunur, skill klasörü `ev\.claude\skills` olur.
  - `tespit_desktop_ayni_klasor`: Yalnızca `LOCALAPPDATA\AnthropicClaude` varsa Desktop ve sohbet satırları bulunur, Desktop'ın skill klasörü `ev\.claude\skills` olur ve `not` alanı boş değildir.
  - `tespit_antigravity_eski_yol`: `.gemini` ve `.gemini\antigravity\skills` var, `config\skills` yok. Skill klasörü eski yol olur.
  - `tespit_ayar_yolu_onceliklidir`: Ayarda Antigravity için `D:\x\skills` varsa o yol kullanılır.
  - `tespit_turkce_kullanici_adi`: Ev klasörü `C:\Users\Ayşe Çolak` ise yol `C:\Users\Ayşe Çolak\.claude\skills` olarak birebir korunur.
  - `hedef_koku_sohbet_gecersiz` ve `klasor_uyarisi`: `C:\a\b` için uyarı döner, `C:\a\skills` için `None` döner.
- [ ] **Step 2:** `cargo test araclar` çalıştır. Beklenen: FAIL.
- [ ] **Step 3:** Fonksiyonları yaz.
- [ ] **Step 4:** `cargo test araclar` çalıştır. Beklenen: PASS.
- [ ] **Step 5:** Commit: `feat: araç algılama`

### Task 3: Kayıt, kurulum, kapatma, kaldırma, zip (Rust)

**Files:**
- Create: `src-tauri/src/kayit.rs`, `src-tauri/src/indirici.rs`, `src-tauri/src/kurulum.rs`
- Test: aynı dosyalarda (`tempfile::TempDir` ve sahte indirici ile)

**Interfaces:**
- Consumes: Task 1 ve Task 2 (`Hedef`).
- Produces:

```rust
// kayit.rs — <app_data>/kayitlar.json
#[derive(Serialize, Deserialize, Clone, PartialEq, Debug)]
#[serde(rename_all = "kebab-case")] pub enum KayitDurumu { Etkin, Kapali, Rehberli }
#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct KurulumKaydi { pub skill_id: String, pub hedef: Hedef, pub sha: String,
  pub kurulma: String /* RFC3339 */, pub durum: KayitDurumu }
pub struct KayitDeposu { dosya: PathBuf }
impl KayitDeposu { pub fn yukle(&self) -> Result<Vec<KurulumKaydi>, Hata>;          // dosya yoksa []
                   pub fn kaydet(&self, k: &[KurulumKaydi]) -> Result<(), Hata>; }  // önce .tmp'ye yazılır, sonra rename edilir
// indirici.rs
pub trait Indirici: Send + Sync { fn indir(&self, url: &str) -> Result<Vec<u8>, Hata>; }
pub struct HttpIndirici;  // reqwest::blocking, 30 sn zaman aşımı, User-Agent "SkillLB"
pub fn ham_url(repo: &str, sha: &str, skill_yolu: &str, dosya: &str) -> String;
// kurulum.rs
#[derive(Deserialize)] pub struct KurIstegi { pub skill_id: String, pub repo: String, pub sha: String,
  pub yol: String, pub dosyalar: Vec<String>, pub uzerine_yaz: bool }
pub struct Kurucu<'a> { pub kok: PathBuf /* hedef skill klasörü */, pub veri: PathBuf /* app_data */,
  pub hedef: Hedef, pub indirici: &'a dyn Indirici, pub depo: &'a KayitDeposu }
impl Kurucu<'_> {
  pub fn kur(&self, i: &KurIstegi) -> Result<KurulumKaydi, Hata>;     // güncelleme de bu fonksiyonla yapılır
  pub fn kaldir(&self, skill_id: &str) -> Result<(), Hata>;           // kayıtlı ya da elle eklenmiş
  pub fn kapat(&self, skill_id: &str) -> Result<(), Hata>;            // kok/<id> → veri/kapali/<hedef>/<id>
  pub fn ac(&self, skill_id: &str) -> Result<(), Hata>;
  pub fn elle_eklenenler(&self) -> Result<Vec<ElleEklenmis>, Hata>;   // kok altında SKILL.md içeren ama kayıtta olmayan klasörler
}
#[derive(Serialize)] pub struct ElleEklenmis { pub ad: String, pub yol: PathBuf }
pub fn zip_hazirla(veri: &Path, i: &KurIstegi, ind: &dyn Indirici) -> Result<PathBuf, Hata>;  // veri/zip/<id>.zip, içinde <id>/...
pub fn rehberli_kaydet(depo: &KayitDeposu, skill_id: &str, sha: &str) -> Result<KurulumKaydi, Hata>;
pub fn rehberli_sil(depo: &KayitDeposu, skill_id: &str) -> Result<(), Hata>;
```
- **`kur` algoritması** (sıra önemli):
  1. Girdiler doğrulanır: id, repo, sha, yol ve tüm dosya yolları.
  2. Kontrol: `kok/<id>` varsa ve kayıtta bu hedef için o id yoksa, `uzerine_yaz` false olduğu sürece `Hata::HedefDolu` döner.
  3. Dosyalar `veri/gecici/<id>-<zaman>` klasörüne indirilir. Herhangi bir hatada bu geçici klasör silinir ve hata döner.
  4. `kok/<id>` varsa `veri/gecici/<id>-eski` konumuna taşınır. Geçici klasör `kok/<id>` yapılır. Bu adım başarısız olursa eski klasör geri taşınır.
  5. Eski klasör silinir, kayıt eklenir ya da güncellenir (`Etkin`, yeni sha), depo kaydedilir.
  6. `kok` klasörü yoksa oluşturulur (`create_dir_all`).
  - `rename` farklı sürücüler arasında başarısız olabilir (veri klasörü C:, kök D:). Bu durumda kopyalayıp silmeye düşülür.
- Bütün yazma işlemlerinden önce `icinde_mi(kok|veri, hedef_yol)` kontrolü yapılır. Diske dokunmadan hemen önce `gercek_alt_yol(kok|veri, hedef_yol)` ile gerçek yol alınır ve işlem bu yol üzerinde yapılır (kök altındaki bir junction/symlink dışarıyı gösteriyorsa `IzinsizYol`).
- `kok/<id>`in kendisi bir bağlantıysa (`symlink_metadata(..).file_type().is_symlink()`, Windows'ta junction da dahil) kaldırma/kapatma yalnızca bağlantıyı siler/taşır, içine girmez; farklı sürücü için kopyala-sil yedeği bağlantıları izlemez. Dosyalar hep yeni oluşturulur (`create_new`), var olan bir dosyanın içine yazılmaz (sabit bağlantılı dışarıdaki dosya değişmesin).
- `ham_url` `yol` ve `dosya` değerlerini `url_yolu` ile kodlar: `%2e%2e`, `#`, `?` adresi `{repo}/{sha}` dışına taşıyamaz. Test `ham_url_kodlar`: `"a/%2e%2e/b"` → `…/a/%252e%252e/b`, `"C#.md"` → `C%23.md`.

- [ ] **Step 1: Başarısız testleri yaz:**
  - `kayit_yoksa_bos`, `kayit_kaydet_yukle_gidis_donus`.
  - `ham_url_bicimi`: `ham_url("anthropics/skills", "<sha>", "skills/pdf", "scripts/a.py")` şunu verir: `"https://raw.githubusercontent.com/anthropics/skills/<sha>/skills/pdf/scripts/a.py"`.
  - `kur_dosyalari_yazar_kayit_ekler`: 2 dosya kurulur. Sonra `kok/pdf/SKILL.md` ve `kok/pdf/scripts/a.py` vardır ve kayıtta `Etkin` durumunda 1 öğe bulunur.
  - `kur_yabanci_klasore_yazmaz`: `kok/pdf` önceden var ve kayıtta yok. `HedefDolu` döner ve klasör içeriği değişmez. Aynı istek `uzerine_yaz: true` ile yapılırsa başarılı olur.
  - `kur_yarida_kalirsa_iz_birakmaz`: İndirici 2. dosyada `Hata::Ag` döndürüyor. `kok/pdf` yoktur, `veri/gecici` boştur, kayıt boştur.
  - `guncelle_hata_eskiyi_korur`: v1 kurulu, v2 kurulumu 2. dosyada hata veriyor. `kok/pdf` v1 içeriğiyle durur ve kayıttaki sha v1 olarak kalır.
  - `kur_kotu_yol_reddedilir`: `dosyalar: ["../../x"]` için `Gecersiz` döner ve indirici hiç çağrılmaz.
  - `kur_turkce_yol`: `kok` değeri `<temp>/Ayşe Ç/skills` ise kurulum başarılı olur.
  - `kapat_ac`: Kapatınca `kok/pdf` yok olur ve `veri/kapali/claude/pdf` oluşur, durum `Kapali` olur. Açınca her şey eski hâline döner.
  - `kaldir_kayitli` ve `kaldir_elle_eklenmis`: Klasör silinir. `kaldir("../x")` için `Gecersiz` döner.
  - `elle_eklenenler_listesi`: `kok/benim/SKILL.md` var, `kok/pdf` kayıtlı, `kok/bos` klasöründe SKILL.md yok. Sonuç yalnızca `["benim"]` olur.
  - `zip_icerigi`: Zip içinde `pdf/SKILL.md` ve `pdf/scripts/a.py` girdileri bulunur. Dosya `veri/zip/pdf.zip` konumunda olur.
  - `rehberli_kaydet_sil`: Kayıt `Rehberli` durumuyla ve `ClaudeSohbet` hedefiyle eklenir, sonra silinir.
- [ ] **Step 2:** `cargo test` çalıştır. Beklenen: FAIL.
- [ ] **Step 3:** `kayit.rs`, `indirici.rs` ve `kurulum.rs` dosyalarını yukarıdaki algoritmayla yaz. Zaman damgası için `chrono` ekleme: `std::time::SystemTime` ile RFC3339 yazan küçük bir yardımcı yeterli, ya da `cargo add time --features formatting` kullan.
- [ ] **Step 4:** `cargo test` çalıştır. Beklenen: hepsi PASS.
- [ ] **Step 5:** Commit: `feat: kurulum, kapatma, kaldırma, zip`

### Task 4: Katalog önbelleği, ayarlar ve Tauri komutları (Rust)

**Files:**
- Create: `src-tauri/src/katalog.rs`, `src-tauri/src/ayarlar.rs`, `src-tauri/src/komutlar.rs`
- Modify: `src-tauri/src/lib.rs` (modüller, eklentiler, `invoke_handler`)
- Test: `katalog.rs` ve `ayarlar.rs` içinde

**Interfaces:**
- Consumes: Task 1–3.
- Produces (Rust):

```rust
pub const KATALOG_URL: &str = "https://csynemes1s.github.io/skilllb-katalog/catalog.json";
#[derive(Serialize)] pub struct KatalogSonucu { pub json: String, pub onbellekten: bool, pub uyari: Option<String> }
pub fn katalog_getir(veri: &Path, ind: &dyn Indirici) -> Result<KatalogSonucu, Hata>;
  // Başarılı indirmede veri/katalog.json'a yazar. Ağ hatasında önbellek varsa {onbellekten:true, uyari:Some(mesaj)},
  // yoksa Hata::Ag. JSON doğrulaması yalnızca "geçerli JSON mu" düzeyinde yapılır, şema doğrulaması arayüzde.
#[derive(Serialize, Deserialize, Default)] pub struct Ayarlar { pub secili_hedefler: Vec<Hedef>,
  pub ozel_yollar: HashMap<Hedef, PathBuf>, pub hepsine_kur: bool, pub ilk_acilis_bitti: bool }
pub fn ayar_yukle(veri: &Path) -> Ayarlar;  pub fn ayar_kaydet(veri: &Path, a: &Ayarlar) -> Result<(), Hata>;
```
- Tauri komutları (arayüzün kullandığı adlar birebir bunlardır, hepsi `async` olur ve işini `spawn_blocking` içinde yapar):
  `araclari_bul() -> Vec<AracBilgisi>`, `katalog_yukle() -> KatalogSonucu`, `ayarlari_al() -> Ayarlar`, `ayarlari_kaydet(ayarlar)`, `kayitlari_al() -> Vec<KurulumKaydi>`, `skill_kur(hedef, istek: KurIstegi) -> KurulumKaydi`, `skill_kaldir(hedef, skill_id)`, `skill_kapat(hedef, skill_id)`, `skill_ac(hedef, skill_id)`, `elle_eklenenler(hedef) -> Vec<ElleEklenmis>`, `rehber_zip(istek) -> String`, `rehberli_onayla(skill_id, sha) -> KurulumKaydi`, `rehberli_kaldir(skill_id)`, `klasor_uyarisi(yol) -> Option<String>`, `klasorde_goster(yol)` (opener `reveal_item_in_dir`).
  - `skill_kur` hedefi `Claude` ya da `Antigravity` olabilir, `ClaudeSohbet` için `Gecersiz` döner. Kök klasör `hedef_koku(hedef, tespit_et(..))` ile bulunur.
  - `klasorde_goster` yalnızca izinli köklerin içindeki yollar için çalışır.

- [ ] **Step 1: Başarısız testleri yaz:**
  - `katalog_basarili_onbellege_yazar`.
  - `katalog_ag_hatasi_onbellekten`: Önbellek var, indirici `Ag` hatası veriyor. `onbellekten:true` olur ve `uyari` değeri `Some` olur.
  - `katalog_onbellek_yok_hata`: Sonuç `Err(Hata::Ag)` olur.
  - `katalog_bozuk_json_onbellegi_ezmez`: İndirici `"<html>"` döndürüyor. Önbellek değişmez, önbellekteki içerik döner.
  - `ayar_varsayilan_ve_gidis_donus`.
- [ ] **Step 2:** `cargo test` çalıştır. Beklenen: FAIL.
- [ ] **Step 3:** Fonksiyonları ve komutları yaz. `lib.rs` içinde `tauri_plugin_dialog::init()` ve `tauri_plugin_opener::init()` eklentilerini kaydet.
- [ ] **Step 4:** `cargo test` çalıştır. Beklenen: PASS. `npm run tauri dev` çalıştır, ardından geliştirici konsolunda `await window.__TAURI__.core.invoke("araclari_bul")` 4 öğe döndürmeli (`withGlobalTauri` yalnızca dev'de açılır ya da `@tauri-apps/api` ile denenir).
- [ ] **Step 5:** Commit: `feat: katalog önbelleği, ayarlar, tauri komutları`

### Task 5: Arayüz mantığı (TS, saf fonksiyonlar)

**Files:**
- Create: `src/katalog/sema.ts` (Plan 1'deki `katalog/scripts/sema.ts` dosyasının birebir kopyası, başına "// KAYNAK: skilllb-katalog/scripts/sema.ts — elle eşitle" yorumu eklenir)
- Create: `src/api/tauri.ts`, `src/lib/durum.ts`, `src/lib/uyum.ts`, `src/lib/arama.ts`, `src/lib/raflar.ts`, `src/i18n/tr.ts`
- Test: `src/lib/*.test.ts`

**Interfaces:**
- Produces:

```ts
// api/tauri.ts — Task 4'teki komutların tipli sarmalayıcıları
export type Hedef = "claude" | "claude-sohbet" | "antigravity";
export type KurulumKaydi = { skill_id: string; hedef: Hedef; sha: string; kurulma: string; durum: "etkin" | "kapali" | "rehberli" };
export type AracBilgisi = { ad: string; hedef: Hedef; bulundu: boolean; skill_klasoru: string | null; not: string | null };
export type HataYaniti = { tur: string; mesaj: string };
export const api: { araclariBul(): Promise<AracBilgisi[]>; katalogYukle(): Promise<{ json: string; onbellekten: boolean; uyari: string | null }>;
  kayitlariAl(): Promise<KurulumKaydi[]>; skillKur(h: Hedef, s: Skill, uzerineYaz?: boolean): Promise<KurulumKaydi>; /* …Task 4'teki her komut */ };
// lib/durum.ts
export type KartDurumu = "kur" | "kurulu" | "guncelle" | "kapali" | "rehberli";
export function kartDurumu(s: Skill, kayitlar: KurulumKaydi[], hedef: Hedef): KartDurumu;
export function guncellemeSayisi(skills: Skill[], kayitlar: KurulumKaydi[]): number;   // rehberli olanlar sayılmaz
// lib/uyum.ts
export function uyum(s: Skill, hedef: Hedef): Uyum;            // "claude-sohbet" → claude uyumu
export function kullanimAdimlari(s: Skill, hedef: Hedef, t: typeof tr): string[];   // kayıtta yoksa tr.varsayilanAdimlar[hedef]
// lib/arama.ts
export function ara(skills: Skill[], q: string): Skill[];      // ad, kisaAciklama, kategori adı; Türkçe büyük-küçük harf ve aksan duyarsız
// lib/raflar.ts
export type Raf = { baslik: string; kategori?: KategoriId; skills: Skill[] };
export function raflariOlustur(k: Katalog, t: typeof tr): { haftanin?: Skill; raflar: Raf[] };
  // Sıra: "Yeni başlayanlar için" (oneCikan), ardından skill'i olan her kategori; her rafta en fazla 8 skill
export function katalogAyristir(json: string): { ok: true; katalog: Katalog } | { ok: false; hata: string };
```
- `api.skillKur(h, s, uzerineYaz=false)` çağrısı `KurIstegi` nesnesini skill'den kurar: `{skill_id: s.id, repo: s.kaynak.repo, sha: s.kaynak.sha, yol: s.kaynak.yol, dosyalar: s.dosyalar.map(d => d.yol), uzerine_yaz}`. `rehberZip` de aynı nesneyi kullanır.
- `tr.ts`, taslaklardaki ve tasarım belgesindeki bütün metinleri içerir: sekme adları, düğme hâlleri (`Kur`, `✓ Kurulu`, `Güncelle`, `Aç`, `Kapat`, `Kaldır`), rehber adımları, SmartScreen'le ilgili olmayan uyarılar, `varsayilanAdimlar: { claude: ["Kur'a bas","Claude'u yeniden aç","Aşağıdaki cümlelerden birini yaz"], "claude-sohbet": [...], antigravity: ["Kur'a bas","Antigravity'de sağ paneldeki Customizations menüsünden skill'in açık olduğunu kontrol et","Aşağıdaki cümlelerden birini yaz"] }`.

- [ ] **Step 1: Başarısız testleri yaz:**
  - `kartDurumu`: Kayıt yoksa `"kur"` olur. Aynı sha ile `etkin` kaydı varsa `"kurulu"` olur. Farklı sha ile `etkin` kaydı varsa `"guncelle"` olur. `kapali` kaydı varsa `"kapali"` olur. Hedef `claude-sohbet` ve kayıt `rehberli` ise `"rehberli"` olur. Başka bir hedefteki kayıt hesaba katılmaz.
  - `guncellemeSayisi_rehberliyi_saymaz`.
  - `uyum_sohbet_claude_ile_ayni`.
  - `kullanimAdimlari_varsayilan`: `nasilKullanilir.antigravity` boşsa `tr.varsayilanAdimlar.antigravity` döner.
  - `ara_turkce`: `"PDF"`, `"pdf"` ve `"ustası"` aramaları "PDF Ustası"yı bulur. `"belge"` araması kategori adından eşleşir. `"İ"` ile `"i"` eşit sayılır.
  - `raflar`: `haftanin` alanı `haftaninSkilli` olan skill olur. İlk raf `oneCikan` skill'lerden oluşur. Skill'i olmayan kategori için raf açılmaz.
  - `katalogAyristir_bozuk`: `"{}"` için `ok:false` döner ve hata metni boş değildir.
- [ ] **Step 2:** `npx vitest run` çalıştır. Beklenen: FAIL.
- [ ] **Step 3:** Fonksiyonları yaz. Arama normalizasyonu için `toLocaleLowerCase("tr")` ve `normalize("NFD").replace(/\p{M}/gu,"")` kullanılır.
- [ ] **Step 4:** `npx vitest run` çalıştır. Beklenen: PASS.
- [ ] **Step 5:** Commit: `feat: arayüz mantığı ve türkçe metinler`

### Task 6: Tema, iskelet bileşenler ve durum deposu

**Files:**
- Create: `src/stil/tokenlar.css`, `src/stil/temel.css`, `src/state/depo.ts`, `src/bilesenler/UstCubuk.tsx`, `src/bilesenler/SkillKarti.tsx`, `src/bilesenler/KurDugmesi.tsx`, `src/bilesenler/UyumRozeti.tsx`, `src/bilesenler/OnayKutusu.tsx`, `src/bilesenler/Bildirim.tsx`, `src/bilesenler/SkillGorseli.tsx`
- Modify: `src/main.tsx` (fontsource importları, CSS)
- Test: `src/bilesenler/SkillKarti.test.tsx`

**Interfaces:**
- Consumes: Task 5.
- Produces:

```ts
// state/depo.ts (zustand)
type Ekran = { ad: "acilis" } | { ad: "arac-secimi" } | { ad: "kesfet" } | { ad: "kategori"; id: KategoriId }
  | { ad: "skill"; id: string } | { ad: "kurulu" } | { ad: "rehber"; id: string };
export const useDepo: UseBoundStore<{ ekran: Ekran; gecmis: Ekran[]; git(e: Ekran): void; geri(): void;
  katalog?: Katalog; cevrimdisi?: string; araclar: AracBilgisi[]; ayarlar: Ayarlar; kayitlar: KurulumKaydi[];
  hedef: Hedef;  /* sağ üst menüdeki seçili hedef */  hedefSec(h: Hedef): void;
  yenile(): Promise<void>;  /* araclari_bul + kayitlari_al */  bildirim?: { tur: "basari" | "hata"; metin: string } }>;
// KurDugmesi: <KurDugmesi skill={s} /> durumunu kartDurumu ile bulur ve tıklamayı tek yerde yönetir:
//   kur / guncelle → api.skillKur. HedefDolu hatasında OnayKutusu açılır ("Üzerine yaz" → uzerineYaz=true).
//   hedef "claude-sohbet" → git({ad:"rehber", id}).
//   Hedef Claude Desktop'tan geliyorsa (araclar içinde Desktop bulundu ve hedef "claude"), başarılı kurulumdan sonra
//   Bildirim'de "Sohbette de kullanmak ister misin?" bağlantısı → rehber.
//   Uyum "bilinmiyor" ise kurmadan önce OnayKutusu: tr.uyumBilinmiyorUyari. "calismaz" ise düğme pasif olur, title=neden.
// SkillGorseli: ikon yoksa kategori renginde, ad baş harflerinden yer tutucu (taslaktaki "PDF" kutuları).
// SkillKarti meta satırı: "★ {yildiz} · {yazar}" + dogrulandi ise "doğrulandı" rozeti + UyumRozeti (indirme sayısı gösterilmez).
```
- `tokenlar.css`: taslak dosyasındaki `:root` token'ları birebir alınır (`--bg`, `--win`, `--fg`, `--muted`, `--line`, `--soft`, `--accent`, `--blue`, `--green`, `--red`, `--hero1`, `--hero2`) ve koyu tema bloğu da eklenir.

- [ ] **Step 1: Başarısız testleri yaz** (`SkillKarti.test.tsx`, `api` modülü `vi.mock` ile sahtelenir):
  - `kart_kur_dugmesi`: Kayıt yoksa düğme metni "Kur" olur.
  - `kart_kurulu`: Aynı sha ile kayıt varsa "✓ Kurulu" görünür.
  - `kart_guncelle`: Farklı sha ile kayıt varsa "Güncelle" görünür.
  - `kart_calismaz_pasif`: Antigravity hedefinde `calismaz` uyumlu skill'in düğmesi `disabled` olur.
  - `kart_hedef_dolu_onay_ister`: `skillKur` önce `{tur:"HedefDolu"}` hatasıyla reddediliyor. Onay kutusu görünür. "Üzerine yaz"a tıklanınca `skillKur` ikinci kez `uzerineYaz=true` ile çağrılır.
- [ ] **Step 2:** `npx vitest run` çalıştır. Beklenen: FAIL.
- [ ] **Step 3:** Bileşenleri yaz.
- [ ] **Step 4:** `npx vitest run` çalıştır. Beklenen: PASS.
- [ ] **Step 5:** Commit: `feat: tema, kart ve kurulum düğmesi`

### Task 7: Açılış, araç seçimi ve katalog yükleme

**Files:**
- Create: `src/ekranlar/Acilis.tsx`, `src/ekranlar/AracSecimi.tsx`, `src/ekranlar/KatalogHatasi.tsx`
- Modify: `src/App.tsx` (ekran yönlendirme: `useDepo().ekran.ad` değerine göre switch)
- Test: `src/ekranlar/Acilis.test.tsx`

**Interfaces:** Consumes: Task 5 ve 6.

- **Davranış:**
  - **Acilis:** Logo yer tutucusunu ve "Bilgisayarında Claude aranıyor…" ilerleme çubuğunu gösterir. `araclariBul`, `ayarlariAl`, `kayitlariAl` ve `katalogYukle` çağrılarını paralel yapar. Ekran en az 800 ms görünür.
    - Katalog hatası varsa ve önbellek de yoksa `KatalogHatasi` gösterilir: hata mesajı ve "Tekrar dene" düğmesi.
    - `ilk_acilis_bitti` false ise `arac-secimi`, değilse `kesfet` ekranına geçilir.
    - Katalog önbellekten geldiyse `cevrimdisi` ayarlanır.
  - **AracSecimi:** Taslaktaki "Skill'leri nereye kuralım?" ekranıdır.
    - Her `AracBilgisi` bir satırda gösterilir: "tek tık kurulum" ya da "rehberli kurulum" etiketi, `not` metni ve kurulu skill sayısı.
    - Bulunmayan araç soluk görünür, yanında "Klasör seç" düğmesi olur. Düğme `@tauri-apps/plugin-dialog` `open({directory:true})` ile klasör seçtirir, `klasorUyarisi` uyarı döndürürse OnayKutusu açılır, onaylanırsa `ozel_yollar` alanına yazılır.
    - Ekranda "İkisi de varsa her skill'i ikisine birden kur" onay kutusu bulunur (`hepsine_kur`).
    - "Seç" düğmesi `secili_hedefler` ve `ilk_acilis_bitti=true` değerlerini kaydeder, ardından `kesfet` ekranına geçer.
    - Hiç araç bulunamadıysa ekranda şu metin görünür: "Claude ya da Antigravity bulunamadı. Kuruluysa klasörünü göster, değilse indirme sayfaları:" ve iki bağlantı (opener `open_url`).
  - `hepsine_kur` true ise `KurDugmesi`, seçili tüm tek-tık hedeflere (`claude`, `antigravity`) sırayla kurulum yapar. Bunu Task 6 dosyasında küçük bir değişiklik olarak ekle.
- [ ] **Step 1: Başarısız testleri yaz:**
  - `acilis_katalog_yok_hata_ekrani`: `katalogYukle` `{tur:"Ag", mesaj:"İnternet…"}` ile reddediliyor. Ekranda "Tekrar dene" düğmesi görünür, düğmeye tıklanınca `katalogYukle` ikinci kez çağrılır.
  - `acilis_onbellekten_cevrimdisi`: `onbellekten:true` gelirse depoda `cevrimdisi` dolu olur.
  - `acilis_ilk_acilis_arac_secimine_gider`.
- [ ] **Step 2:** `npx vitest run` çalıştır. Beklenen: FAIL. **Step 3:** Bileşenleri yaz. **Step 4:** `npx vitest run` çalıştır. Beklenen: PASS. `npm run tauri dev` çalıştır, gerçek makinede araç listesini gözle kontrol et.
- [ ] **Step 5:** Commit: `feat: açılış ve araç seçimi`

### Task 8: Keşfet, Kategoriler ve arama

**Files:**
- Create: `src/ekranlar/Kesfet.tsx`, `src/ekranlar/Kategori.tsx`, `src/bilesenler/Raf.tsx`, `src/bilesenler/HedefMenusu.tsx`
- Test: `src/ekranlar/Kesfet.test.tsx`

**Interfaces:** Consumes: `raflariOlustur`, `ara`, `SkillKarti`, `useDepo`.

- **Keşfet:** Taslaktaki "Ekran 1" ile aynıdır: üst çubuk, haftanın skill'i bölümü (Detay ve Kur düğmeleriyle), kategori çipleri ve raflar ("Tümünü gör →" bağlantısı Kategori ekranına götürür).
  - Arama kutusu dolunca raflar gizlenir ve sonuçlar ızgara olarak gösterilir. Sonuç yoksa "Sonuç yok" mesajı çıkar.
  - Ekranda "Yalnız uyumluları göster" anahtarı bulunur. Açıkken seçili hedefte `calismaz` olan skill'ler gizlenir. Kapalıyken bu skill'ler soluk görünür.
  - `cevrimdisi` doluysa üstte bir şerit görünür.
- **HedefMenusu:** Sağ üstteki "Kurulacak yer: … ▾" menüsüdür. Yalnızca bulunan hedefleri listeler, `hedefSec` çağırır.
- [ ] **Step 1: Başarısız testleri yaz:**
  - `kesfet_haftanin_skilli_gorunur`.
  - `kesfet_arama_sonuclari`: "excel" yazılınca raflar kaybolur, yalnızca Excel kartı kalır.
  - `kesfet_uyumlu_filtre`: Antigravity hedefinde anahtar açılınca `calismaz` kart kaybolur.
- [ ] **Step 2–4:** Testi çalıştır ve FAIL gör, bileşenleri yaz, testi çalıştır ve PASS gör.
- [ ] **Step 5:** Commit: `feat: keşfet, kategoriler, arama`

### Task 9: Skill sayfası ve Desktop rehberi

**Files:**
- Create: `src/ekranlar/SkillSayfasi.tsx`, `src/ekranlar/DesktopRehberi.tsx`, `src/bilesenler/Markdown.tsx`, `src/bilesenler/OrnekKarti.tsx`
- Test: `src/ekranlar/SkillSayfasi.test.tsx`, `src/ekranlar/DesktopRehberi.test.tsx`

**Interfaces:** Consumes: `kullanimAdimlari`, `uyum`, `KurDugmesi`, `api.rehberZip`, `api.rehberliOnayla`, `api.klasordeGoster`.

- **Skill sayfası:** Taslaktaki "Skill sayfası" ile aynıdır.
  - Başlık bölümü, büyük Kur düğmesi ve "<hedef ad>'a kurulacak" yazısı.
  - Sekmeler: Genel bakış (kapak ya da önce/sonra görselleri, neIseYarar), Nasıl kullanılır (`kullanimAdimlari` ve `ornekCumleler` + Kopyala), Örnekler (`ornekler`), GitHub (`readme` Markdown ile, `dosyalar` listesi, "GitHub'da aç ↗").
  - Sağ sütun: Bilgiler (sürüm, `guncellemeTarihi` göreli olarak, boyut KB, lisans, uyum, kaynak), Güvenlik ve Benzerler.
  - **Kopyala:** `navigator.clipboard.writeText` ile kopyalar, başarılı olursa "Kopyalandı" bildirimi gösterir.
  - **Lisans:** `durum: "kisitli"` ise lisans satırında "Kısıtlı lisans: yalnızca kaynaktan indirilir" yazar. `"yok"` ise "Lisans belirtilmemiş" yazar.
  - **Güvenlik kutusu:** `betikler.length` 0 ise "Bu skill betik çalıştırmaz." yazar. Değilse "Bu skill N betik çalıştırır." yazar ve `agIpucu` durumuna göre "İnternete bağlanabilir." ya da "İnternete bağlandığına dair bir iz yok." eklenir. "Dosyaları gör" GitHub sekmesine geçirir.
  - **Video örneği:** `tur: "video"` olan örnek kapak, başlık, üretici ve "İzle ↗" (opener `open_url`) ile gösterilir. Gömme yapılmaz.
  - **Markdown:** `react-markdown` ile, ham HTML kapalı olarak gösterilir. Bağlantılar opener ile dış tarayıcıda açılır.
- **DesktopRehberi:** Taslaktaki "4 · Desktop kurulum rehberi" ile aynıdır.
  - Açılınca `rehberZip` çağrılır. "zip hazır · Klasörü aç" (`klasordeGoster`) ve 3 adım gösterilir. Ekran görüntüsü yerine şimdilik `public/rehber/adim-1.png` … `adim-3.png` yer tutucuları kullanılır.
  - "Claude Desktop'ı aç" düğmesi `opener open_url("claude://")` çağırır. Başarısız olursa sessizce yok sayılır.
  - "Yükledim, tamam" düğmesi `rehberliOnayla` çağırır ve önceki ekrana döner.
- [ ] **Step 1: Başarısız testleri yaz:**
  - `skill_sekme_gecisi`: "GitHub" sekmesine tıklanınca readme başlığı görünür.
  - `skill_kopyala`: Kopyala düğmesi `clipboard.writeText` fonksiyonunu ilk örnek cümleyle çağırır.
  - `skill_guvenlik_metni`: 2 betik ve `agIpucu:false` için şu metin görünür: "Bu skill 2 betik çalıştırır. İnternete bağlandığına dair bir iz yok."
  - `skill_kisitli_lisans`.
  - `rehber_zip_ve_onay`: `rehberZip` çağrılır, "Yükledim, tamam" düğmesi `rehberliOnayla(id, sha)` çağırır.
- [ ] **Step 2–4:** Testi çalıştır ve FAIL gör, bileşenleri yaz, testi çalıştır ve PASS gör.
- [ ] **Step 5:** Commit: `feat: skill sayfası ve desktop rehberi`

### Task 10: Kurulu ekranı

**Files:**
- Create: `src/ekranlar/Kurulu.tsx`
- Test: `src/ekranlar/Kurulu.test.tsx`

**Interfaces:** Consumes: `kayitlar`, `api.elleEklenenler`, `api.skillKaldir/Kapat/Ac/Kur`, `api.rehberliKaldir`, `guncellemeSayisi`.

- Taslaktaki "Ekran 2" ile aynıdır.
  - Filtreler: Hepsi, Güncelleme var, Uygulamadan kurulan, Elle eklenmiş, Rehberli.
  - Satır düğmeleri duruma göre değişir:
    - **etkin:** "Aç" (skill klasörünü `klasordeGoster` ile gösterir), "Kapat", "Kaldır". Güncelleme varsa "Güncelle" de görünür.
    - **kapali:** "Aç" (skill'i etkinleştirir, `skillAc` çağırır) ve "Kaldır". Bu iki "Aç" düğmesinin metinleri `tr.ts` içinde ayrı tutulur: `klasoruAc` ve `etkinlestir`.
    - **rehberli:** "Güncelle" (sürüm farklıysa rehber ekranını açar) ve "Kaldır". Kaldır, Claude'da nasıl kaldırılacağını anlatan bir OnayKutusu açar ve onaylanınca `rehberliKaldir` çağırır.
    - **elle eklenmiş:** "Klasörü aç" ve "Kaldır".
  - Bütün "Kaldır" işlemleri önce OnayKutusu açar.
  - "Tümünü güncelle (n)" düğmesi yalnızca etkin ve güncellemesi olan kayıtları sırayla günceller. Rehberli güncelleme varsa altta şu bilgi çıkar: "N skill'in sohbet tarafında elle güncellenmesi gerekiyor".
  - Kayıtta olup katalogda bulunmayan skill'ler "Katalogdan kaldırılmış" etiketiyle gösterilir. Yalnızca "Kaldır" düğmesi olur.
- [ ] **Step 1: Başarısız testleri yaz:**
  - `kurulu_tumunu_guncelle_rehberliyi_atlar`: 1 etkin ve güncellemesi olan, 1 rehberli ve güncellemesi olan kayıt var. `skillKur` 1 kez çağrılır ve bilgi metni görünür.
  - `kurulu_kaldir_onay_ister`: Onaylanmadan `skillKaldir` çağrılmaz.
  - `kurulu_elle_eklenmis_listelenir`.
  - `kurulu_katalogda_olmayan`.
- [ ] **Step 2–4:** Testi çalıştır ve FAIL gör, bileşeni yaz, testi çalıştır ve PASS gör.
- [ ] **Step 5:** Commit: `feat: kurulu ekranı`

### Task 11: README, sürüm iş akışı ve uçtan uca deneme

**Files:**
- Create: `README.md`, `LICENSE` (MIT, 2026, csyNEMES1S), `.github/workflows/surum.yml`, `docs/gorseller/smartscreen-1.png` ve `smartscreen-2.png` (yer tutucu; gerçek ekran görüntülerini sahibi ekler)

- **README (Türkçe):** Şu bölümleri içerir: ne olduğu, ekran görüntüsü yer tutucusu, "İndir" (Releases bağlantısı), **"Windows uyarısı çıkarsa"** bölümü, desteklenen araçlar ve skill klasörleri tablosu (§5.3), "Skill'ini kataloğa ekle" (katalog reposuna bağlantı), "Anthropic veya Google ile resmi bir bağı yoktur." notu ve lisans. "Windows uyarısı çıkarsa" bölümünün metni birebir şöyle olmalı:
  > *"Windows bilgisayarınızı korudu" uyarısı çıkarsa → **Ek bilgi** → **Yine de çalıştır**.* Uygulama imzasız olduğu için çıkar; virüs anlamına gelmez, kaynak kodun tamamı bu repoda.
- **surum.yml:** `push: tags: ["v*"]` ile tetiklenir, `windows-latest` üzerinde çalışır, sırasıyla `actions/checkout`, `setup-node 22`, `dtolnay/rust-toolchain@stable`, `npm ci`, `npx vitest run`, `cargo test --manifest-path src-tauri/Cargo.toml` adımlarını uygular. Ardından `tauri-apps/tauri-action@v0` ile `tagName: ${{ github.ref_name }}`, `releaseName: "SkillLB ${{ github.ref_name }}"` ve `releaseDraft: true` ayarlarıyla sürüm oluşturur. Release gövdesine SmartScreen paragrafı eklenir. Gereken izin: `contents: write`.
- [ ] **Step 1:** Dosyaları yaz.
- [ ] **Step 2: Uçtan uca elle deneme** (`npm run tauri dev`, gerçek katalogla; sonuçları kullanıcıya rapor et):
  1. İlk açılışta araç seçimi ekranı gelir ve Claude Code bulunur.
  2. PDF skill'i kurulur, `%USERPROFILE%\.claude\skills\pdf\SKILL.md` oluşur.
  3. "Kurulu" ekranında Kapat seçilince klasör kaybolur, Aç seçilince geri gelir, Kaldır seçilince silinir.
  4. Hedef Antigravity yapılıp bir skill kurulur, `.gemini\config\skills\<id>` oluşur.
  5. Claude Desktop (sohbet) hedefi seçilince rehber açılır ve zip dosyası `%APPDATA%\io.github.csynemes1s.skilllb\zip\` altında oluşur.
  6. İnternet kapatılıp uygulama yeniden açılınca çevrimdışı şeridi görünür.
- [ ] **Step 3:** `npm run tauri build` çalıştır. Beklenen: `src-tauri/target/release/bundle/nsis/SkillLB_0.1.0_x64-setup.exe` oluşur. Kurulup açıldığında Step 2'deki 1. ve 2. maddeler yeniden doğrulanır.
- [ ] **Step 4:** Commit: `docs: readme ve sürüm iş akışı`
- [ ] **Step 5:** **Kullanıcıya sor, onay almadan yapma:** `gh repo create csyNEMES1S/skilllb --public --source . --push`, ardından `git tag v0.1.0 && git push origin v0.1.0`. Release taslak olarak oluşur. Yayınlama kararı kullanıcıya bırakılır.

---

## Task 3 incelemesinden sonraki görevler için zorunlu notlar (2026-11-14)

- **Task 4:**
  - Açılışta, bulunan her tek-tık hedefi için `Kurucu::artiklari_temizle()` bir kez çağrılır (`spawn_blocking` içinde).
  - `tauri-plugin-single-instance` eklenir: ikinci pencere açılmaz, var olan pencere öne gelir. Bu resmi Tauri eklentisi, eklenmesi onaylandı.
  - Katalog için `indirici.rs` içinde ayrı bir kurucu (`HttpIndirici::katalog()`) yazılır. Bu kurucu yalnızca `KATALOG_URL` önekine izin verir, aynı yönlendirme, boyut ve zaman aşımı kurallarıyla çalışır.
  - `reqwest::blocking::Client` her istekte yeniden oluşturulmaz, önbelleğe alınır.
  - Komut yanıtları ve istekleri snake_case kullanır (`skill_id`, `uzerine_yaz`). `durum` değerleri `"etkin" | "kapali" | "rehberli"` olur.
  - `ozel_yollar` mutlak ve var olan bir klasör olmalıdır. Sürücü kökü, ev klasörünün kendisi ve `C:\Windows` altı reddedilir.
  - `klasorde_goster` komutu `gercek_alt_yol` kontrolünden geçer. `where.exe` tam yoluyla çağrılır (`%SystemRoot%\System32\where.exe`).
  - Yeni komut: `yedek_klasorunu_ac()` (`yedek_klasoru` + reveal).
- **Task 9 (HedefDolu onayı):** Onay metni şunu söylemeli: "Mevcut klasör yedeklenecek (SkillLB veri klasörü › yedek)".
- **Task 10:**
  - Elle eklenmiş skill'i kaldırma onayında "yedeğe taşınır" ifadesi geçmeli.
  - Ekranda "Yedekleri göster" düğmesi bulunur.
  - Etkin kaydı olup klasörü bulunmayan satırda "Klasör bulunamadı" yazar ve Güncelle ile Kaldır düğmeleri sunulur.

---

### Task 12: Skill listesi paylaşma (kullanıcı isteği, 2026-11-14)

**Amaç:** Kullanıcı kurduğu skill'lerden bir liste yapıp arkadaşına tek bir bağlantı olarak gönderebilsin. Arkadaşı bağlantıya tıklayınca SkillLB açılsın, listeyi göstersin ve "Hepsini kur" düğmesiyle hepsini kursun.

**Bağlantı biçimi:**
- Paylaşılan bağlantı: `https://csynemes1s.github.io/skilllb-katalog/liste.html#v=1&s=pdf,xlsx,docx&ad=<url-kodlu ad>`
- Bu bir web adresi olduğu için WhatsApp, Discord ve benzeri uygulamalarda tıklanabilir görünür.
- Sayfa listeyi gösterir ve iki düğme sunar:
  - **"SkillLB'de aç"** düğmesi `skilllb://liste?v=1&s=…&ad=…` adresini açar.
  - **"SkillLB'yi indir"** düğmesi Releases sayfasına götürür.
- Uygulama, `tauri-plugin-deep-link` (2.x) ile `skilllb` şemasını Windows'a kaydeder. Kayıt NSIS kurulumu sırasında yapılır.

**Güvenlik:**
- Listede yalnızca katalogdaki **skill id'leri** taşınır. Repo, sha ya da dosya bilgisi taşınmaz. Kurulum her zaman uygulamanın kendi kataloğundan yapılır.
- Geçersiz id'ler atılır. Desen: `^[a-z0-9][a-z0-9-]{0,63}$`, en fazla 100 id.
- `ad` güvenilmez düz metindir: en fazla 60 karakter olur, denetim karakterleri silinir, yalnızca metin olarak gösterilir (HTML olarak asla).

**Files:**
- Create: `src/lib/paylasim.ts`
- Test: `src/lib/paylasim.test.ts`
- Create: `src/ekranlar/PaylasilanListe.tsx`, `src/bilesenler/PaylasDiyalogu.tsx`
- Modify: `src-tauri` tarafı: deep-link eklentisi, `tauri.conf.json` içinde `plugins.deep-link.desktop.schemes: ["skilllb"]`, single-instance ile birlikte gelen argümandaki bağlantının arayüze olayla (`liste-acildi`) iletilmesi, ilk açılıştaki argüman.
- Create (katalog reposu): `katalog/site/liste.html`
  - Bağımsız bir sayfadır, harici script kullanmaz, CSP meta etiketi içerir.
  - `catalog.json`'dan skill adlarını `textContent` ile gösterir.
  - Derleme bu dosyayı `dist/`'e kopyalar.

**Interfaces:**
```ts
export type Liste = { ad: string; idler: string[] };
export function listeBaglantisi(l: Liste): string;            // https://…/liste.html#v=1&s=…&ad=…
export function listeCoz(girdi: string): Liste | null;         // https liste.html adresini, skilllb:// adresini ya da yapıştırılan metni kabul eder; geçersizse null döner
export function listeEsle(l: Liste, k: Katalog): { bulunan: Skill[]; bilinmeyen: string[] };
```

**Ekranlar:**
- **Kurulu ekranı:** "Listemi paylaş" düğmesi bir diyalog açar. Diyalogda kurulu katalog skill'leri onay kutularıyla listelenir, hepsi işaretli gelir. Kullanıcı isteğe bağlı olarak listeye bir ad verir. "Bağlantıyı kopyala" düğmesi ve "Kopyalandı" bildirimi vardır.
- **"Liste aç" alanı:** Bağlantı yapıştırılıp açılabilir. Deep link çalışmazsa bu yedek yoldur.
- **PaylasilanListe ekranı:**
  - Başlıkta listenin adı görünür. Skill'ler uyumluluk rozetli kartlar olarak listelenir. Katalogda bulunmayan id'ler "Bu skill katalogda yok" olarak gösterilir.
  - **"Hepsini kur (n)"** düğmesi seçili hedefe sırayla kurar. Zaten kurulu olanlar ve `calismaz` olanlar atlanır ve nedeni yazılır. Sonunda "n kuruldu, m atlandı" özeti çıkar.
  - Hedef `claude-sohbet` ise "Hepsini kur" yerine her skill için rehber gösterilir.

**Testler:**
- `listeBaglantisi_ve_coz_gidis_donus`
- `listeCoz_skilllb_semasi`
- `listeCoz_gecersiz_idleri_atar`
- `listeCoz_100_siniri`
- `listeCoz_ad_temizlenir`
- `listeCoz_baska_alan_adi_null`: `https://evil.com/liste.html#…` için null döner.
- `listeEsle_bilinmeyen`
- `PaylasilanListe_hepsini_kur_atlananlari_yazar`: sahte `api` ile çalışır.

## Task 4 incelemesinden sonraki notlar (2026-11-14)

- `skill_kur` ve `rehber_zip` isteği Rust tarafında katalogla doğrulanır: `skill_id` → `repo`, `yol`, `sha` ve `dosyalar` (sıra önemsiz) `katalog_yukle`nin en son döndürdüğü katalogla (yoksa `veri/katalog.json`) birebir aynı olmalı; değilse `Gecersiz` ("… Kataloğu yenileyip tekrar dene."). Arayüz `skill_kur`dan önce en az bir kez `katalog_yukle` çağırmış olmalı (açılış akışı zaten çağırıyor). Komut ve alan adları değişmedi.
- `skill_kaldir` kaydı olmayan bir öğeyi yalnız `elle_eklenenler`deki kurala uyuyorsa (içinde `SKILL.md` olan klasör/bağlantı) kaldırır; yoksa `Gecersiz`.
- `opener:allow-open-url` kapsamı yalnız `https://*` ve tam olarak `claude://`. `http://`, `mailto:`, `file:` ve `with` (program seçimi) reddedilir. Markdown bağlantıları için arayüz yalnız https bağlantılarını opener'a vermeli.
- CSP açık (`tauri.conf.json`): `script-src 'self'`, `img-src 'self' data: https:`, `connect-src ipc: http://ipc.localhost`, `style-src 'self' 'unsafe-inline'`. Arayüz dış adrese `fetch` yapamaz (bütün ağ işi Rust'ta); satır içi `<script>` ve `eval` çalışmaz. Masaüstünde `tauri dev` CSP uygulamaz; CSP'yi denemek için `npx tauri build --debug --no-bundle`.
- Kalan risk: `ayarlari_kaydet` ile `ozel_yollar` arayüzden keyfi (yasaklı olmayan) bir klasöre çevrilebilir. Zarar sınırlı (kalıcı silme yok, kullanıcı öğeleri `veri/yedek`e taşınır, kaldırma yalnız SKILL.md'li klasörlere), ama tam kapatmak için klasör seçimi Rust'ta yapılmalı (ör. `ozel_yol_sec(hedef)` komutu dialog'u Rust'tan açıp kaydeder; `ayarlari_kaydet` `ozel_yollar`ı değiştiremez). İleride ele alınabilir.

## Task 5–8 arayüz incelemesinden sonraki notlar (2026-11-14)

- Uyum rozeti `lib/uyum.ts › uyumRozeti` içinde: "bilinmiyor" hiçbir zaman "Yalnızca …" sayılmaz; biri bilinmiyorsa "Claude ✓ · Antigravity ?" gösterilir. Skill sayfası (Task 9) ve Kurulu/Paylaşma listeleri aynı `UyumRozeti`ni kullanmalı.
- Tıklanabilir bir kapsayıcının içindeki düğmeler (kart, satır) tıklamayı bir sarmalayıcıda `stopPropagation` ile durdurmalı: pasif (`disabled`) düğmeye yapılan tıklama kapsayıcıya düşüp istemeden gezinmeye yol açıyordu.
- `OnayKutusu` açılınca odak "Vazgeç"te, Tab içeride döner, Esc vazgeçer, dışarı tıklama basma+bırakma perdedeyse sayılır, kapanınca odak geri verilir. Yeni onaylar bu bileşeni kullanmalı.
- `KurDugmesi`: seçili tek-tık hedef bulunamadıysa "Araç seç" der ve araç seçimine götürür. Hedef `claude-sohbet` iken düğme rehbere gider; Task 9'a kadar orada geçici "yakında" gövdesi var — Task 9 bunu kapatmalı. `hepsine_kur` açıkken seçili hedefte skill zaten kuruluysa düğme pasif kalır, öbür hedefe kurulum Kurulu ekranından (Task 10) yapılır.

---

### Task 13: Çok dilli arayüz: Türkçe ve İngilizce, başka dillere açık (kullanıcı isteği, 2026-11-14)

**Amaç:**
- Arayüz Türkçe ve İngilizce olsun.
- Yeni bir dil eklemek tek bir dosya eklemekle olsun.
- Çeviri **çalışma anında bir çeviri servisiyle yapılmaz.** Yapılırsa API anahtarı gerekir, kullanıcı metni dış servise gider ve kalite belirsiz olur. Diller önceden çevrilmiş dosyalar olarak gelir.

**Dil dosyaları:**
- `src/i18n/tr.ts` kaynak dildir. Tipi `Metinler` olur: `export type Metinler = typeof tr`.
- `src/i18n/en.ts` aynı yapıda İngilizce çeviridir. TypeScript bir anahtar eksikse hata verir.
- `src/i18n/index.ts`:
  - `DILLER = [{kod:"tr", ad:"Türkçe"}, {kod:"en", ad:"English"}]`
  - `useMetinler()`, depodaki `dil` değerine göre `tr` ya da `en` döndürür.
  - Bileşenler artık `tr`'yi doğrudan import etmez, `useMetinler()` kullanır.
  - Testlerde kullanılan `t` parametreleri aynı kalır.
- **İlk dil:** `navigator.language` "tr" ile başlıyorsa Türkçe, değilse İngilizce olur.
- **Dil seçimi kalıcı:** Rust `Ayarlar` yapısına `dil: Option<String>` eklenir. Değer yalnızca `tr` ya da `en` olabilir, bilinmeyen değer atılır. Rust testi yazılır.
- **Dil seçici:** Üst çubukta küçük bir "TR ▾ / EN ▾" menüsü. Araç seçimi ekranında da bulunur.
- **Rust hata mesajları:** Türkçe kalır. Arayüz bilinen `tur` değerlerini (`Ag`, `IzinReddi`, `HedefDolu`, `AracYok`, `Gecersiz`, `IzinsizYol`, `Io`) kendi dil dosyasındaki metinle gösterir. Rust'ın `mesaj` alanı yalnızca ayrıntı olarak, parantez içinde eklenir.

**Katalog metinleri:**
- Katalog derlemesi (`katalog/scripts/derle.ts`), SKILL.md frontmatter'ındaki özgün `description` alanını `aciklamaOrijinal` olarak yayınlar. Yayınlanan şemada bu alan opsiyoneldir, bilinmeyen alan kuralı sayesinde eski uygulamalar bozulmaz.
- Kayıt şemasına opsiyonel `en` alanı eklenir: `{ ad?, kisaAciklama?, neIseYarar?, ornekCumleler? }`. Böylece sahibi elle İngilizce yazabilir.
- **İngilizce arayüzde gösterilecek metin:** önce `en` alanı, yoksa `aciklamaOrijinal` (çoğu skill'in özgün dili İngilizce), o da yoksa Türkçe metin. Örnek cümlelerin İngilizcesi yoksa bölüm "Example prompts are in Turkish" notuyla gösterilir.
- `katalog/scripts/sema.ts` ve `src/katalog/sema.ts` birlikte güncellenir ve birebir aynı kalır.

**Yeni dil ekleme rehberi:** README'ye eklenir. `src/i18n/<kod>.ts` dosyasını `en.ts`'den kopyala, çevir, `DILLER` listesine ekle, PR aç.

**Testler:**
- `en_tum_anahtarlar_var`: tip denetimi ve çalışma anında anahtar karşılaştırması
- `dil_varsayilan_tarayici_dili`
- `dil_secimi_kaydedilir`
- `ingilizce_aciklama_yedek_sirasi`
- Rust: `ayar_dil_dogrulanir`
- Katalog: `derle_aciklama_orijinal`
