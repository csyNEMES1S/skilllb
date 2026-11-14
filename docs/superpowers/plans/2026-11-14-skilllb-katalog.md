# SkillLB Katalog — Yapım Planı (Plan 1 / 2)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `csyNEMES1S/skilllb-katalog` reposunu kurmak. Repo sahibinin yazdığı skill kayıtlarını kaynak GitHub repolarından gelen bilgilerle birleştirip tek bir `catalog.json` yayınlayacak. Kaynakta yeni sürüm çıkınca da onay için bir Pull Request açacak.

**Architecture:** Node 22 + TypeScript betikleri (`tsx` ile çalışır), zod şeması, vitest. GitHub erişimi tek bir `Getirici` arayüzünün arkasında durur, testlerde sahte bir getirici kullanılır. Günlük GitHub Actions işi `derle` ve `guncelle` komutlarını çalıştırır. `catalog.json` GitHub Pages'e yayınlanır.

**Tech Stack:** Node 22, TypeScript 5, tsx, zod 3, yaml 2 (frontmatter elle ayrılır, gray-matter **kullanılmaz**: `---js` frontmatter'ı eval ile çalıştırıyor), vitest 2, GitHub Actions, `gh` CLI.

**Spec:** `docs/superpowers/specs/2026-11-14-skilllb-design.md` (§3, §5.1, §5.2, §5.5, §7)

## Global Constraints

- Skill dosyaları **asla** bu repoya kopyalanmaz. Repoda yalnızca kayıtlar, sahibinin kendi görselleri ve üretilen `catalog.json` bulunur.
- Kullanıcıya sunulan sürüm her zaman kayıttaki **sabitlenmiş `kaynak.sha`** değeridir. Derleme işi bu değeri asla kendiliğinden ilerletmez, yalnızca PR açar.
- `otomatikGuncelle` alanı şemada bulunur, varsayılanı `false` olur. 1. sürümde hiçbir kod bu alana göre davranmaz.
- Başka siteler (SkillsMP vb.) kazınmaz. Tek veri kaynağı GitHub REST API ve `raw.githubusercontent.com` adresidir.
- Kategori kimlikleri sabittir: `belge-ofis`, `tasarim`, `kod-test`, `veri-grafik`, `yazi`, `guvenlik`, `diger`.
- Yerel konum: `skill-LB/katalog/` (ayrı bir git reposu). Uygulama reposunun `.gitignore` dosyasına `katalog/` satırı eklenir.
- Yayın adresi: `https://csynemes1s.github.io/skilllb-katalog/catalog.json`
- Kullanıcıya görünen metinler Türkçe olur. Kod tanımlayıcıları bu plandaki adlarla birebir aynı yazılır.

## Review Focus

1. **Kaynak klasörü silinmiş ya da taşınmış bir kayıt:** Derleme tümden çökmemeli. O kayıt atlanmalı, uyarı yazılmalı, diğerleri yayınlanmalı. (Task 3'te `derle_eksik_kaynagi_atlar`)
2. **Çok sayıda dosya ya da alt klasör içeren skill (`scripts/`, `assets/`):** `dosyalar` listesi özyinelemeli olmalı ve yollar skill klasörüne göre göreli yazılmalı. (Task 2'de `dosyaListesi_ozyinelemeli`)
3. **Lisans bilgisi olmayan repo, ya da `LICENSE.txt` dosyasının skill klasörünün içinde durması** (`anthropics/skills` belge skill'lerinde böyle): `lisans.durum` doğru belirlenmeli. (Task 2'de `lisans_skill_klasorundeki_dosyadan`)
4. **Aynı güncelleme için ikinci gün yeniden PR açılması:** Dal zaten varsa yeni PR açılmamalı. (Task 4'te `guncelleme_dal_adi_sabit`, iş akışında dal kontrolü)
5. **Kayıtta yazım hatası** (bilinmeyen kategori, eksik alan): Derleme anlaşılır bir hata mesajıyla, kayıt dosyasının adını vererek dursun. (Task 1'de `kayit_hatali_kategori_dosya_adiyla`)

---

### Task 1: Repo iskeleti ve şema

**Files:**
- Create: `katalog/package.json`, `katalog/tsconfig.json`, `katalog/.gitignore` (`node_modules`, `dist`)
- Create: `katalog/scripts/sema.ts`
- Create: `katalog/scripts/kayitOku.ts`
- Test: `katalog/test/sema.test.ts`

**Interfaces:**
- Produces (`sema.ts`): zod şemaları ve tipler. **Bu dosya Plan 2'de uygulamaya birebir kopyalanır.**

```ts
export const KATEGORILER = [
  { id: "belge-ofis", ad: "Belge & Ofis" }, { id: "tasarim", ad: "Tasarım" },
  { id: "kod-test", ad: "Kod & Test" }, { id: "veri-grafik", ad: "Veri & Grafik" },
  { id: "yazi", ad: "Yazı" }, { id: "guvenlik", ad: "Güvenlik" }, { id: "diger", ad: "Diğer" },
] as const;
export type KategoriId = typeof KATEGORILER[number]["id"];
export type AracId = "claude" | "antigravity";           // uyumluluk anahtarları
export type Uyum = { durum: "calisir" | "calismaz" | "bilinmiyor"; neden?: string; sahibiDenedi: boolean };
export type Ornek = { tur: "gorsel" | "video"; baslik: string; uretici?: string; url: string; kapak?: string };

// Sahibinin yazdığı kayıt (kayitlar/<id>.yaml)
export type Kayit = {
  id: string;                       // ^[a-z0-9][a-z0-9-]{0,63}$ ve dosya adıyla aynı
  ad: string; kisaAciklama: string; neIseYarar: string[]; kategori: KategoriId;
  kaynak: { repo: string; yol: string; dal: string; sha: string };  // repo: "owner/name", sha: 40 hex
  gorseller?: { ikon?: string; kapak?: string; onceSonra?: string[] };   // repo içi göreli yol ya da https URL
  ornekCumleler: string[];
  nasilKullanilir?: { claude?: string[]; antigravity?: string[] };     // yoksa uygulama varsayılan adımları gösterir
  uyumluluk: Record<AracId, Uyum>;
  dogrulandi?: boolean; oneCikan?: boolean; haftaninSkilli?: boolean;
  ornekler?: Ornek[]; benzerler?: string[]; otomatikGuncelle?: boolean;
};

// Yayınlanan skill (catalog.json içinde)
export type Skill = Required<Omit<Kayit, "kaynak" | "gorseller" | "nasilKullanilir">> & {
  kaynak: Kayit["kaynak"] & { url: string };     // https://github.com/<repo>/tree/<sha>/<yol>
  gorseller: { ikon?: string; kapak?: string; onceSonra: string[] };   // hepsi mutlak https URL
  nasilKullanilir: { claude?: string[]; antigravity?: string[] };
  surum: string;                    // SKILL.md "version" alanı, yoksa commit tarihi "YYYY-MM-DD"
  guncellemeTarihi: string;         // sabit sha'nın commit tarihi, ISO
  lisans: { spdx: string | null; durum: "acik" | "kisitli" | "yok" };
  yildiz: number; yazar: string;    // yazar = repo sahibi
  readme: string;                   // SKILL.md gövdesi (frontmatter hariç), markdown
  dosyalar: { yol: string; boyut: number }[];   // skill klasörüne göre göreli, özyinelemeli
  boyut: number;                    // dosyalar toplamı, bayt
  guvenlik: { betikler: string[]; agIpucu: boolean };
};
export type Katalog = { surum: 1; olusturulma: string; kategoriler: typeof KATEGORILER; skills: Skill[] };
export const KayitSemasi: z.ZodType<Kayit>;  export const KatalogSemasi: z.ZodType<Katalog>;
```

- Produces (`kayitOku.ts`): `kayitlariOku(klasor: string): Promise<Kayit[]>`. `kayitlar/*.yaml` dosyalarını okur ve doğrular. Hata mesajı `"<dosya adı>: <zod yolu> <mesaj>"` biçiminde olur ve ilk hatada fırlatılır.

- [ ] **Step 1:** `katalog/` klasöründe `git init`, `npm init -y`, ardından `npm i zod@3 yaml@2 gray-matter@4` ve `npm i -D typescript@5 tsx vitest@2 @types/node@22`. package.json betikleri: `"test": "vitest run"`, `"derle": "tsx scripts/derle-cli.ts"`, `"guncelle": "tsx scripts/guncelle-cli.ts"`.
- [ ] **Step 2: Başarısız testleri yaz** (`test/sema.test.ts`):
  - `kayit_gecerli_ornek`: tam bir örnek kayıt `KayitSemasi.parse` ile hatasız geçer.
  - `kayit_hatali_kategori_dosya_adiyla`: geçici klasöre `pdf-ustasi.yaml` dosyası `kategori: ofis` değeriyle yazılır. `kayitlariOku` şu hatayla reddedilir: `/pdf-ustasi\.yaml: kategori/`.
  - `kayit_id_dosya_adiyla_ayni_olmali`: `a.yaml` içinde `id: b` varsa hata `/a\.yaml: id/` olur.
  - `kayit_sha_40_hex`: `sha: "main"` reddedilir.
  - `kayit_repo_bicimi`: `repo: "../x"` reddedilir. Desen: `^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$`.
  - `kayit_yol_guvenli`: `kaynak.yol` içinde `..` geçmesi ya da yolun `/` ile başlaması reddedilir.
- [ ] **Step 3:** `npm test` çalıştır. Beklenen: modül bulunamadığı için FAIL.
- [ ] **Step 4:** `sema.ts` ve `kayitOku.ts` dosyalarını yaz. `kayitOku` için `yaml.parse` ve `KayitSemasi.safeParse` kullan.
- [ ] **Step 5:** `npm test` çalıştır. Beklenen: 6 test PASS.
- [ ] **Step 6:** Commit: `git add -A && git commit -m "feat: katalog şeması ve kayıt okuyucu"`

### Task 2: GitHub getirici, SKILL.md ayrıştırma, güvenlik taraması

**Files:**
- Create: `katalog/scripts/getirici.ts`, `katalog/scripts/skillMd.ts`, `katalog/scripts/tarama.ts`
- Test: `katalog/test/getirici.test.ts`, `katalog/test/tarama.test.ts`, `katalog/test/sahteGetirici.ts`

**Interfaces:**
- Produces:

```ts
export interface Getirici {
  commit(repo: string, sha: string): Promise<{ sha: string; tarih: string }>;
  sonCommit(repo: string, dal: string, yol: string): Promise<{ sha: string; tarih: string }>;  // yolu etkileyen son commit
  agac(repo: string, sha: string): Promise<{ yol: string; tur: "blob" | "tree"; boyut: number }[]>;  // tüm repo, recursive
  dosya(repo: string, sha: string, yol: string): Promise<string>;     // raw.githubusercontent.com
  repoBilgi(repo: string): Promise<{ yildiz: number; sahip: string; lisansSpdx: string | null }>;
}
export function githubGetirici(token?: string): Getirici;            // fetch + "Authorization: Bearer"
export function dosyaListesi(agac: Awaited<ReturnType<Getirici["agac"]>>, skillYolu: string): { yol: string; boyut: number }[];
export function lisansBelirle(repoSpdx: string | null, dosyalar: { yol: string }[], lisansMetni?: string): Skill["lisans"];
// skillMd.ts
export function skillMdAyristir(metin: string): { ad?: string; aciklama?: string; surum?: string; govde: string };
// tarama.ts
export function guvenlikTara(dosyalar: { yol: string; icerik?: string }[]): Skill["guvenlik"];
```

- `lisansBelirle` kuralı: skill klasöründe `LICENSE*` dosyası varsa ve metninde "Apache License", "MIT License" ya da "BSD" geçiyorsa sonuç `acik` olur, spdx metinden çıkarılır. Dosya varsa ama bu ifadeler yoksa `kisitli` olur, spdx `null`. Klasörde lisans dosyası yoksa `repoSpdx` kullanılır: `null` ya da `"NOASSERTION"` ise `yok`, değilse `acik`.
- `guvenlikTara` kuralı: uzantısı `.py .js .mjs .cjs .ts .sh .ps1 .bat .cmd .rb` olan dosyalar `betikler` listesine girer. Betik içeriklerinde `requests.`, `urllib`, `http.client`, `fetch(`, `axios`, `curl `, `wget `, `Invoke-WebRequest`, `socket.` ifadelerinden biri geçiyorsa `agIpucu = true` olur.

- [ ] **Step 1: Başarısız testleri yaz:**
  - `dosyaListesi_ozyinelemeli`: Ağaçta `skills/pdf/SKILL.md`, `skills/pdf/scripts/a.py`, `skills/pdf/scripts/lib/b.py`, `skills/docx/SKILL.md` ve `skills/pdf/scripts` (tree) var. Beklenen: `["SKILL.md","scripts/a.py","scripts/lib/b.py"]`. Tree girdileri ve başka skill'ler listeye girmez.
  - `lisans_skill_klasorundeki_dosyadan`: Dosyalarda `LICENSE.txt` var, metin `"© Anthropic. All rights reserved... source-available"`. Beklenen: `{spdx:null,durum:"kisitli"}`.
  - `lisans_repo_apache`: Lisans dosyası yok, `repoSpdx` değeri `"Apache-2.0"`. Beklenen: `{spdx:"Apache-2.0",durum:"acik"}`.
  - `lisans_yok`: `repoSpdx` değeri `null`. Beklenen: `durum:"yok"`.
  - `skillMd_frontmatter`: `"---\nname: pdf\ndescription: PDF işleri\nversion: 1.4\n---\n# Başlık"` girdisi şunu verir: `{ad:"pdf",aciklama:"PDF işleri",surum:"1.4",govde:"# Başlık"}`.
  - `tarama_betik_ve_ag`: `scripts/a.py` içinde `import requests` var, `notes.md` de listede. Beklenen: `{betikler:["scripts/a.py"],agIpucu:true}`.
  - `tarama_ag_yok`: `scripts/a.py` içinde `print(1)` var. Beklenen: `agIpucu:false`.
- [ ] **Step 2:** `npm test` çalıştır. Beklenen: FAIL.
- [ ] **Step 3:** Fonksiyonları yaz. `githubGetirici` şu uç noktaları kullanır: `GET /repos/{repo}/commits/{sha}`, `GET /repos/{repo}/commits?sha={dal}&path={yol}&per_page=1`, `GET /repos/{repo}/git/trees/{sha}?recursive=1`, `GET /repos/{repo}`. Dosyalar `https://raw.githubusercontent.com/{repo}/{sha}/{yol}` adresinden okunur. HTTP 404 gelirse `class BulunamadiHatasi extends Error` fırlatılır. `test/sahteGetirici.ts` dosyası, bellekteki bir nesneden `Getirici` döndüren `sahteGetirici(veri)` fonksiyonunu içerir.
- [ ] **Step 4:** `npm test` çalıştır. Beklenen: hepsi PASS.
- [ ] **Step 5:** Commit: `feat: github getirici, lisans ve güvenlik taraması`

### Task 3: Derleme (`catalog.json`)

**Files:**
- Create: `katalog/scripts/derle.ts`, `katalog/scripts/derle-cli.ts`
- Test: `katalog/test/derle.test.ts`

**Interfaces:**
- Consumes: Task 1 (`Kayit`, `Katalog`, `KatalogSemasi`, `kayitlariOku`) ve Task 2'deki her şey.
- Produces: `derle(kayitlar: Kayit[], g: Getirici, gorselTabanUrl: string, uyar: (m: string) => void): Promise<Katalog>`. Komut satırı: `npm run derle -- --cikti dist/catalog.json`. `GITHUB_TOKEN` ortam değişkenini okur. Görsel taban adresi `https://csynemes1s.github.io/skilllb-katalog/` olur. `gorseller/**` klasörü `dist/gorseller/` altına kopyalanır.

- [ ] **Step 1: Başarısız testleri yaz** (sahte getiriciyle):
  - `derle_sabit_sha_kullanir`: Kayıttaki sha `aaa…` (40 karakter), kaynak dalın son commit'i `bbb…`. Çıktıda `kaynak.sha` değeri `aaa…` olur, `dosya()` çağrıları da yalnızca `aaa…` ile yapılır.
  - `derle_alanlari_doldurur`: Çıktıda `surum` "1.4", `readme` gövde metni, `yazar` repo sahibi ve `boyut` dosya boyutlarının toplamı olur. `kaynak.url` değeri `https://github.com/anthropics/skills/tree/aaa…/skills/pdf` olur.
  - `derle_surum_yoksa_tarih`: Frontmatter'da version alanı yoksa ve commit tarihi `2026-11-10T09:00:00Z` ise `surum` değeri `"2026-11-10"` olur.
  - `derle_gorsel_goreli_yol_mutlak_olur`: `ikon: gorseller/pdf/ikon.png` değeri `https://csynemes1s.github.io/skilllb-katalog/gorseller/pdf/ikon.png` olur. `https://…` ile başlayan değerler aynen kalır.
  - `derle_eksik_kaynagi_atlar`: İki kayıttan birinin `agac` çağrısında SKILL.md bulunamıyor. Çıktıda 1 skill kalır ve `uyar` fonksiyonu `/pdf-ustasi/` içeren bir mesajla çağrılır.
  - `derle_cikti_semaya_uyar`: Sonuç `KatalogSemasi.parse` ile hatasız geçer.
  - `derle_benzerler_bilinmeyeni_atar`: `benzerler: ["yok-boyle"]` değeri `[]` olur ve uyarı verilir.
- [ ] **Step 2:** `npm test` çalıştır. Beklenen: FAIL.
- [ ] **Step 3:** `derle` fonksiyonunu yaz. Kayıtlar sırayla işlenir, her kayıt için `agac` (repo başına önbellekli), `dosya(SKILL.md)`, `commit` ve `repoBilgi` (repo başına önbellekli) çağrılır. Betik içerikleri yalnızca `betikler` dosyaları için indirilir. Varsayılanlar: `dogrulandi/oneCikan/haftaninSkilli/otomatikGuncelle` için `false`, `ornekler/benzerler/onceSonra` için `[]`.
- [ ] **Step 4:** `npm test` çalıştır. Beklenen: PASS.
- [ ] **Step 5:** Commit: `feat: katalog derleme`

### Task 4: Güncelleme bulma ve PR metni

**Files:**
- Create: `katalog/scripts/guncelleme.ts`, `katalog/scripts/guncelle-cli.ts`
- Test: `katalog/test/guncelleme.test.ts`

**Interfaces:**
- Produces:

```ts
export type Guncelleme = { id: string; eskiSha: string; yeniSha: string; dal: string; baslik: string; govde: string;
  eklenen: string[]; silinen: string[]; degisen: string[]; yeniBetikler: string[]; agIpucuYeni: boolean };
export function guncellemeleriBul(kayitlar: Kayit[], g: Getirici): Promise<Guncelleme[]>;
export function kayitShaGuncelle(yamlMetni: string, yeniSha: string): string;   // yorumları ve sırayı korur (yaml Document API)
```
- `dal` değeri: `guncelleme/<id>-<yeniSha ilk 7>`. `baslik` değeri: `Güncelleme: <ad> (<eski7> → <yeni7>)`.
- `govde` Türkçe Markdown olur: eklenen, silinen ve değişen dosya listeleri, "⚠ Yeni betik: …" satırları, ağ erişimi ipucu yeni belirdiyse "⚠ Ağ erişimi ipucu belirdi" satırı ve `https://github.com/<repo>/compare/<eski>...<yeni>` bağlantısı.
- Komut satırı: `npm run guncelle -- --cikti dist/guncellemeler.json`

- [ ] **Step 1: Başarısız testleri yaz:**
  - `guncelleme_yok_ayni_sha`: Son commit kayıttaki sha ile aynıysa sonuç `[]` olur.
  - `guncelleme_dosya_farklari`: Eski ağaçta `SKILL.md, a.py`, yeni ağaçta `SKILL.md(boyut değişti), b.py` var. Beklenen: `eklenen:["b.py"]`, `silinen:["a.py"]`, `degisen:["SKILL.md"]`, `yeniBetikler:["b.py"]`.
  - `guncelleme_dal_adi_sabit`: `dal` değeri `"guncelleme/pdf-ustasi-bbbbbbb"` olur.
  - `guncelleme_ag_ipucu_yeni`: Eski sürümde ağ ipucu yok, yenide var. Beklenen: `agIpucuYeni:true` ve gövdede `"Ağ erişimi"` geçer.
  - `kayitShaGuncelle_yorumu_korur`: `"# not\nkaynak:\n  sha: aaa\n"` girdisinin çıktısında `# not` korunur ve `sha: bbb` yazar.
- [ ] **Step 2:** `npm test` çalıştır. Beklenen: FAIL.
- [ ] **Step 3:** Fonksiyonları yaz. Değişen dosya, ağaçtaki `boyut` farkına göre belirlenir (blob sha alanı varsa ona göre).
- [ ] **Step 4:** `npm test` çalıştır. Beklenen: PASS.
- [ ] **Step 5:** Commit: `feat: güncelleme bulma ve PR metni`

### Task 5: Başlangıç kayıtları (Türkçe içerik)

**Files:**
- Create: `katalog/kayitlar/*.yaml` (15–20 adet), `katalog/gorseller/.gitkeep`, `katalog/README.md` ("Kayıt nasıl eklenir", alan açıklamaları, örnek kayıt)

**Interfaces:** Consumes: Task 1'deki `Kayit` şeması.

- [ ] **Step 1:** `gh api repos/anthropics/skills/git/trees/main?recursive=1` ile `skills/*/SKILL.md` yollarını listele. Her biri için `gh api "repos/anthropics/skills/commits?path=skills/<ad>&per_page=1"` ile sabitlenecek sha değerini al.
- [ ] **Step 2:** `anthropics/skills` içindeki skill'lerin her biri için bir kayıt yaz (pdf, docx, pptx, xlsx, frontend-design, canvas-design, algorithmic-art, mcp-builder, skill-creator, webapp-testing, brand-guidelines, internal-comms, slack-gif-creator, theme-factory, web-artifacts-builder, doc-coauthoring vb., ağaçta gerçekten hangileri varsa). Ardından en az 2 topluluk skill'i ekle. Her kayıtta şunlar olmalı: Türkçe `ad`, en çok 60 karakterlik `kisaAciklama`, 3 maddelik `neIseYarar`, kopyalanabilir 2–3 Türkçe `ornekCumleler` ve kategori.
  - `uyumluluk.claude` için `{durum: calisir, sahibiDenedi: false}` yazılır.
  - `uyumluluk.antigravity` için iki durum var: Claude'a özel araçlara dayanan skill'lerde (ör. artifact üreten `web-artifacts-builder`) `calismaz` ve bir `neden` yazılır. Diğerlerinde `bilinmiyor` yazılır.
  - Hiçbir kayıtta `dogrulandi: true` olmaz. Bu işareti sahibi verir.
  - Yalnızca bir kayıtta `haftaninSkilli: true` olur (pdf). 4 kayıtta `oneCikan: true` olur.
- [ ] **Step 3:** Doğrulama: `GITHUB_TOKEN=$(gh auth token) npm run derle -- --cikti dist/catalog.json` çalıştır. Beklenen: hatasız biter, `dist/catalog.json` içinde kayıt sayısı kadar skill bulunur, uyarı çıkmaz.
- [ ] **Step 4:** Commit: `feat: başlangıç kayıtları`

### Task 6: Günlük iş akışı ve yayın

**Files:**
- Create: `katalog/.github/workflows/gunluk.yml`

**Interfaces:** Consumes: `npm run derle`, `npm run guncelle`, `dist/guncellemeler.json` (`Guncelleme[]`).

İş akışının yapısı:
- Tetikleyiciler: `schedule: cron "0 4 * * *"`, `workflow_dispatch` ve `push` (main, `kayitlar/**` ile `gorseller/**`).
- Gereken izinler: `contents: write`, `pull-requests: write`, `pages: write`, `id-token: write`.
- **İş 1 `yayinla`:** checkout → setup-node 22 → `npm ci` → `npm test` → `npm run derle` → `actions/upload-pages-artifact` (dist) → `actions/deploy-pages`.
- **İş 2 `guncellemeler`** (yalnızca schedule ve workflow_dispatch tetiklediğinde çalışır): `npm run guncelle` ile güncellemeleri bulur. `guncellemeler.json` dosyasındaki her öğe için:
  1. Dal uzakta zaten varsa (`git ls-remote --heads origin <dal>`) öğe atlanır.
  2. Yoksa dal açılır, `kayitShaGuncelle` küçük bir `tsx -e` betiğiyle uygulanır ve commit yapılır.
  3. Dal push edilir ve `gh pr create --title <baslik> --body <govde> --base main --head <dal>` ile PR açılır.

- **Güvenli kabuk kullanımı (Task 4 incelemesinden, zorunlu):** `baslik` ve `govde` kabuğa güvenilmez metin olarak girer, çünkü `kayit.ad` serbest metindir ve dosya adları üçüncü taraftan gelir.
  - Hiçbir değer `${{ }}` ile `run:` satırına gömülmez. Değerler `jq -r` ile okunup tırnaklı değişkenlere konur.
  - Gövde `$RUNNER_TEMP/govde.md` dosyasına yazılır ve `--body-file` ile verilir.
  - Dal adı ayrıca `^guncelleme/[a-z0-9-]+-[0-9a-f]{7}$` desenine göre kontrol edilir.
  - `kayitShaGuncelle` yerine `npm run guncelle -- --uygula "$ID" "$SHA"` kullanılır.
  - `gh pr create` başarısız olursa dal silinir (`git push origin --delete "$DAL"`). Silinmezse ertesi gün "dal var" diye öğe atlanır ve güncelleme kaybolur.
  - Dal kontrolü `gh pr list --head "$DAL" --state all --json number -q length` ile yapılır. `GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}` ortam değişkeni olarak verilir.
- [ ] **Step 1:** İş akışını yaz.
- [ ] **Step 2:** **Kullanıcıya sor, onay almadan yapma:** `gh repo create csyNEMES1S/skilllb-katalog --public --source katalog --push`. Ardından repo ayarlarından iki şey açılmalı: Settings → Pages → Source: "GitHub Actions" ve Settings → Actions → "Allow GitHub Actions to create and approve pull requests". Bu iki adımı kullanıcıya tarif et.
- [ ] **Step 3:** Doğrulama: `gh workflow run gunluk.yml` çalıştır, ardından `gh run watch` ile izle. Beklenen: iki iş de yeşil biter, `curl -s https://csynemes1s.github.io/skilllb-katalog/catalog.json | head -c 200` komutu `{"surum":1` ile başlayan bir çıktı verir.
- [ ] **Step 4:** Commit ve push: `ci: günlük derleme ve güncelleme PR'ları`
