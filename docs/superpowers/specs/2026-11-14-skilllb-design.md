# SkillLB — Tasarım Belgesi (1. sürüm)

Tarih: 2026-11-14 · Durum: taslak, onay bekliyor · "SkillLB" geçici isim.
Ekran taslakları: https://claude.ai/artifact/BceWxt3QbTQ5sY9p42rk64 (kaynak: `docs/superpowers/specs/skilllb-taslak.html`)

## 1. Amaç ve neden

Skill kurmak bugün zor: GitHub'da repo bulmak, `npx` ile uğraşmak, klasörü doğru yere kopyalamak, skill'in ne yaptığını README'den çözmek gerekiyor. Çoğu insan bunu bilmiyor ya da saatlerce uğraşıyor.

SkillLB, skill'ler için **CurseForge mantığında bir masaüstü "mod yöneticisi"**: vitrinde gez, skill'e tıkla, ne işe yaradığını ve nasıl kullanıldığını gör, **Kur**'a bas, git kullan. Terminal yok, klasör kopyalama yok.

**Kimin için:** Hem Claude Code / terminal bilen kullanıcı, hem de "skill" kelimesini ilk kez duyan kişi. Tasarımın ölçüsü ikincisi: o kullanabiliyorsa öteki zaten kullanır.

**Desteklenen araçlar (1. sürüm):** Claude Code, Claude Desktop, Google Antigravity. (Antigravity, kullanıcının çevresinde parası olmadığı için Claude yerine ücretsiz araç kullanan kişiler için.)

**Dağıtım:** GitHub'da açık kaynak repo; kullanıcı **Releases**'tan tek bir Windows `.exe` indirir.

**Başarı (1. sürüm):** Kullanıcının çevresindeki ~10 kişi uygulamayı indirip Claude ya da Antigravity'yi seçebiliyor, vitrinden bir skill'i tek tıkla (Desktop sohbet tarafı için rehberle) kurup kullanabiliyor.

## 2. Hedefler, hedef dışı, karşı-hedefler

**Hedefler (1. sürüm)**
- Logolu açılış → kurulu araçları otomatik bulma → kurulum hedefi seçme.
- Keşfet vitrini, kategori rafları, A tarzı kartlar.
- Skill detay sayfası: açıklama, nasıl kullanılır, kopyalanabilir örnek cümleler, örnek galerisi (yalnız sahibinin eklediği), GitHub sekmesi, güvenlik özeti, uyumluluk.
- Tek tıkla kur / güncelle / kaldır / kapat; "Kurulu" ekranı.
- Claude Desktop sohbet tarafı için rehberli kurulum.
- Skill listesi GitHub'daki kaynak repolardan + sahibinin hazırladığı katalogdan gelir.

**Hedef dışı (2. sürüme)**
- Kullanıcıların örnek göndermesi, GitHub ile giriş, onay kuyruğu, şikâyet düğmesi (tasarımı §6.7'de not olarak duruyor).
- Kod imzalama sertifikası.
- Mac / Linux sürümleri (mimari engel olmasın ama derlenmez).

**Karşı-hedefler (teknik olarak çalışsa bile başarısızlık sayılır)**
- Kullanıcıyı terminale, `npx`'e ya da elle klasör kopyalamaya mecbur bırakmak.
- Bir aracın çalışmayacağı skill'i uyarısız kurmak.
- Vitrinin başka bir siteyi izinsiz kazımaya ya da başkasının dosyalarını yeniden barındırmaya dayanması.
- Uygulamanın skill klasörleri dışında bir yere yazması.
- Claude / Anthropic logosu kullanmak ya da resmi ürün gibi görünmek.

## 3. Kısıtlar

- **Platform:** Windows 10/11, tek `.exe` (installer kabul; NSIS ya da MSI builder'a bırakıldı). WebView2 Windows'ta hazır kabul edilir.
- **İmzasız exe:** SmartScreen uyarısı çıkacak. README ve Release notlarında resimli bölüm zorunlu: *"Windows bilgisayarınızı korudu" → **Ek bilgi** → **Yine de çalıştır**.* Altında: "Uygulama imzasız olduğu için çıkar; virüs anlamına gelmez, kaynak kodun tamamı bu repoda."
- **Telif / lisans:**
  - Uygulama kodu MIT.
  - Skill dosyaları **asla katalog reposunda ya da uygulamada barındırılmaz**; kurulum anında kaynak repodan indirilir. Her skill sayfasında yazar, lisans ve kaynak linki görünür.
  - Kısıtlı lisanslı ya da lisanssız skill'ler katalogda gösterilebilir ve kaynaktan indirilir, ama asla kopyalanıp dağıtılmaz. Lisans alanı "yok" ya da "kısıtlı" ise skill sayfasında bu açıkça yazar. Lisans durumu her derlemede skill klasöründeki lisans dosyasından otomatik belirlenir. 2026-11-14 tarihinde yapılan kontrolde `anthropics/skills` içindeki belge skill'leri de Apache-2.0 lisanslıydı.
  - Videolar (ör. Instagram Reels içerik üreticileri) **yeniden yüklenmez**: kapak görseli + üretici adı + "İzle ↗" linki ya da platformun resmi gömme özelliği.
  - README'de "Anthropic veya Google ile resmi bağı yoktur" notu.
- **Skill siteleri (SkillsMP vb.):** izinsiz kazınmaz. Açık API sunan site varsa kullanılabilir; aksi hâlde kaynak GitHub reposu esas alınır.
- **GitHub API sınırı:** Uygulama çalışırken GitHub API'ye toplu istek atmaz; tek bir önceden üretilmiş katalog JSON'u indirir (§5.2).
- **Dil:** Arayüz 1. sürümde Türkçe; metinler sonradan çeviri eklenebilecek şekilde tek yerde (i18n dosyası) tutulur. Katalog açıklamaları Türkçe, yoksa kaynak İngilizce açıklama gösterilir.

## 4. Yaklaşımlar

Görünüş her yolda aynı; fark exe boyutu, hız, güvenlik ve bakımda.

| | **A) Tauri 2 + React (seçildi)** | B) Electron + React | C) .NET WPF/WinUI |
|---|---|---|---|
| Exe boyutu | ~5–15 MB | ~100–200 MB | küçük |
| Bellek | ~50–100 MB | ~200–400 MB | düşük |
| Güvenlik | Arayüz yalnız izin verilen komutları çağırır; yazma yalnız skill klasörlerine kısıtlanabilir | Varsayılan geniş yetki | — |
| Çapraz platform | ileride Mac/Linux | var | yok |
| Ekosistem | iyi | en geniş | dar, modern mağaza görünümü zor |

**Karar: A — Tauri 2 + React (TypeScript).** Kullanıcı seçti. Gerekçe: uygulamanın işi "liste göster, dosya indir, klasöre koy"; Electron'un fazladan gücüne gerek yok, Tauri'nin küçüklüğü ve dosya yetkisini daraltma imkânı doğrudan kullanıcıya yarıyor. C, modern vitrin görünümü ve çapraz platform eksikliği yüzünden elendi.

**Veri kaynağı (her yolda ortak, karar verildi):** ayrı katalog reposu + günlük GitHub Actions ile üretilen tek JSON (§5.2). Uygulamanın her açılışta GitHub'ı canlı taraması reddedildi (istek sınırı, yavaşlık, kürasyon yok).

## 5. Kararlaştırılan yapı

### 5.1 Repolar
Her iki repo da **`csyNEMES1S`** GitHub hesabında olacak (kullanıcı kararı). Uygulama kodu bu klasörde (`projelerim\skill-LB`) yaşar. ortak-nokta yapısı bu proje için kullanılmaz.

1. **Uygulama reposu** (bu klasör): Tauri uygulaması, README (SmartScreen bölümü dahil), GitHub Actions ile her sürüm etiketinde Windows exe derleyip Releases'a koyar.
2. **Katalog reposu** (`skilllb-katalog`, ad değişebilir): sahibinin elle yazdığı skill kayıtları + günlük derleme işi + yayınlanan `catalog.json` (GitHub Pages ya da raw URL).

### 5.2 Katalog
- Sahibi her skill için bir kayıt yazar (YAML/JSON, biçim builder'a bırakıldı). Kayıttaki alanlar en az:
  `id`, `ad`, `kısa açıklama`, `uzun açıklama / ne işe yarar maddeleri`, `kategori`, `kaynak` (GitHub `owner/repo` + skill klasör yolu + izlenecek dal), `görseller` (ikon, kapak, önce/sonra), `örnek cümleler`, `nasıl kullanılır` adımları (araca göre farklılaşabilir), `uyumluluk` (her araç için `çalışır` / `çalışmaz` + neden / `bilinmiyor`, ve `sahibi denedi` bayrağı), `doğrulandı` rozeti, `öne çıkan` / `haftanın skill'i` işaretleri, `örnekler` (sahibinin eklediği görseller ve video linkleri: başlık, üretici, link, kapak), `benzer skill'ler`.
- Görseller katalog reposunda durabilir (sahibinin kendi ürettiği içerik).
- **Günlük GitHub Actions işi:** her kaydın kaynak reposundan SKILL.md ön bilgisini (ad, açıklama), README'yi, dosya listesini, son commit SHA'sını/tarihini, lisansı, yıldız sayısını çeker; skill klasöründe çalıştırılabilir dosya (`.py`, `.js`, `.sh`, `.ps1` vb.) olup olmadığını ve ağ erişimi ipucu taşıyıp taşımadığını tarar (güvenlik özeti için); hepsini sahibinin kaydıyla birleştirip tek `catalog.json` yayınlar.
- Sürüm = kaynak klasörün son commit SHA'sı (gösterimde SKILL.md'de sürüm alanı varsa o, yoksa tarih).
- **Güncellemeler onaylı (kullanıcı kararı):** Her katalog kaydı **sabitlenmiş bir commit SHA'sı** tutar. Kullanıcılara yalnız bu sürüm sunulur. Günlük iş, kaynak dalda yeni bir commit bulursa yalnızca bilgileri yenilemekle kalmaz, katalog reposunda bir **Pull Request** de açar. Bu PR'da yeni SHA, değişen dosyaların listesi ve güvenlik taramasındaki farklar ("yeni betik eklendi", "ağ erişimi ipucu belirdi") yer alır. Sahibi PR'ı birleştirince güncelleme kullanıcılara gider. "Doğrulandı" rozeti sabitlenmiş sürüm için geçerlidir.
  - İleride kayıt başına ya da genel bir `otomatik_guncelle: true` ayarı ile PR beklemeden otomatik yayına geçilebilmeli. 1. sürümde bu ayar yapılmaz, ama şema buna yer bırakır.
- İndirme sayısı: 1. sürümde güvenilir bir kaynak yoksa gösterilmez ya da GitHub yıldızı gösterilir (taslaktaki "12k" yer tutucu).

### 5.3 Araç algılama ve kurulum hedefleri
| Araç | Algılama (builder doğrular) | Kurulum yeri | Yöntem |
|---|---|---|---|
| Claude Code | `%USERPROFILE%\.claude` klasörü ve/veya PATH'te `claude` | `%USERPROFILE%\.claude\skills\<skill>\` | tek tık: klasöre kopyala |
| Claude Desktop — Code sekmesi | Claude Desktop kurulu: `%LOCALAPPDATA%\AnthropicClaude`, `%APPDATA%\Claude` ya da Microsoft Store sürümü için `%LOCALAPPDATA%\Packages\Claude_pzs8sxrjxfjjc` (2026-11-14'te geliştirici makinesinde doğrulandı) | aynı `~/.claude/skills` | tek tık |
| Claude Desktop — sohbet tarafı | Claude Desktop kurulu | Claude'un kendi deposu (dışarıdan yazılamıyor) | rehberli: zip hazırla → klasörü aç → resimli 3 adım (§6.5) |
| Antigravity | `%USERPROFILE%\.gemini`, `%LOCALAPPDATA%\Programs\Antigravity` ya da `…\Programs\Antigravity IDE` | `%USERPROFILE%\.gemini\config\skills\<skill>\` (eski sürüm: `~/.gemini/antigravity/skills/`) | tek tık |

- **Kurulum hedefleri (benim kararım):** Uygulama üç hedefle çalışır:
  1. **Claude (Code + Desktop Code sekmesi):** ikisi aynı `~/.claude/skills` klasörünü okuduğu için tek hedef, tek kayıt. Açılış ekranında Claude Code ve Claude Desktop ayrı satırlarda bulunur ama bu klasörü paylaştıklarını söyleyen bir not gösterilir.
  2. **Claude Desktop sohbet:** rehberli hedef (§6.5).
  3. **Antigravity.**
  Claude Desktop seçiliyken **Kur** önce klasöre tek tıkla kurar (Code sekmesi için), sonra "Sohbette de kullanmak ister misin?" sorusuyla rehberi önerir. "N skill kurulu" sayısı hedef başına hesaplanır.
- Bulunamayan araç için "Klasör seç" ile elle yol gösterme. **(Benim kararım)** Seçilen klasöre yazma izni yalnız çalışma anında ve yalnız o klasör için verilir. Klasörün adı `skills` değilse ya da bilinen bir araç klasörünün içinde değilse uyarı gösterilir.
- Birden fazla araç seçilebilir; "her skill'i seçtiklerimin hepsine kur" seçeneği (öneri, kullanıcıya gösterildi).
- Sağ üstteki "Kurulacak yer ▾" menüsünden hedef her an değişir.

### 5.4 Kurulum davranışı
- **Kur:** skill klasörünü kaynak repodan (belirtilen commit) indir → hedef klasöre yaz → yerel kayıt dosyasına (uygulama veri klasöründe) `skill id, araç, yol, SHA, tarih` yaz.
- **Güncelle:** katalogdaki SHA, yerel kayıttakinden farklıysa düğme "Güncelle" olur; eski klasörü değiştirir. "Tümünü güncelle" toplu yapar.
- **Kaldır:** klasörü sil + kayıttan çıkar (uygulama içi onay adımıyla).
- **Kapat:** silmeden devre dışı bırakma — klasörü uygulamanın kendi "kapalı skill'ler" alanına taşır, "Aç" geri taşır.
- **Elle eklenmiş:** hedef klasörlerde olup kayıtta olmayan skill'ler "elle eklenmiş" etiketiyle listelenir; "Klasörü aç" ve "Kaldır" sunulur.
- Kurulum sonrası araca göre bilgi: Claude Code/Desktop "Claude'u yeniden aç", Antigravity "sağ paneldeki Customizations'da etkin olduğunu kontrol et".
- Uygulama yalnız yukarıdaki skill klasörlerine ve kendi veri klasörüne yazar (Tauri yetki kapsamı buna göre daraltılır). **(Benim kararım)** Desktop rehberinin zip dosyası İndirilenler'e değil, uygulamanın veri klasöründeki `zip` alt klasörüne yazılır. "Klasörü aç" Explorer'da o klasörü açar.
- **Rehberle kurulanlar (benim kararım):** Uygulama Claude'un sohbet tarafındaki depoyu okuyamaz. Bu yüzden bu kayıtlar "Kurulu" ekranında **"rehberli"** etiketiyle durur ve kullanıcının "Yükledim" beyanına dayanır. Eylemler: **Güncelle**, yeni zip'i hazırlayıp rehberi tekrar açar. **Kaldır**, Claude'da nasıl kaldırılacağını anlatan kısa bir rehber gösterir ve kaydı siler. **Kapat** bu kayıtlarda sunulmaz. "Tümünü güncelle" bu kayıtları atlar ve "N skill'in sohbet tarafında elle güncellenmesi gerekiyor" bilgisini gösterir. "Rehberli" filtresi de §6.6'daki filtrelere eklenir.

### 5.5 Uyumluluk
- Her kartta rozet: "Claude ✓ · Antigravity ✓", "Yalnızca Claude", ya da "uyumluluk bilinmiyor".
- Seçili araçla uyumsuz skill'ler soluk görünür ve nedenini söyler; "yalnız uyumluları göster" filtresi.
- "Bilinmiyor" olanı kurarken kısa uyarı.

## 6. Ekranlar (taslaklarla birebir)

6.1 **Açılış:** logo + "Bilgisayarında Claude aranıyor…" ilerleme çubuğu (Antigravity de taranır).
6.2 **Hoş geldin / araç seçimi:** bulunan her araç bir satır; "tek tık" / "rehberli" etiketi, kurulu skill sayısı, "Bulunamadı mı? Klasör seç". İlk açılıştan sonra hatırlanır.
6.3 **Keşfet:** üst çubuk (logo, Keşfet · Kategoriler · Kurulu (n), arama, "Kurulacak yer ▾"), "Haftanın skill'i" büyük vitrin, kategori çipleri, yatay raflar ("Yeni başlayanlar için", kategori rafları, "Tümünü gör →"). Kart: görsel, ad, tek satır açıklama, meta (yıldız/yazar/doğrulandı), uyumluluk rozeti, düğme (Kur / ✓ Kurulu / Güncelle).
   **Kategoriler** sekmesi: bir kategorinin tüm skill'lerini ızgara olarak gösterir. **Arama:** ad, açıklama, kategori üzerinde yerel arama.
6.4 **Skill sayfası:** başlık (ikon, ad, doğrulandı, açıklama, yazar · sürüm · kategori · lisans, büyük Kur + "X'e kurulacak"); sekmeler Genel bakış / Nasıl kullanılır / Örnekler / GitHub; sağ sütun Bilgiler, Güvenlik ("N betik çalıştırır, internete bağlanır/bağlanmaz" + "Dosyaları gör"), Bunlar da işine yarar.
   - Nasıl kullanılır: seçili araca göre adımlar + **Kopyala** düğmeli örnek cümleler.
   - Örnekler: sahibinin görselleri ve video kartları ("İzle ↗"); 1. sürümde "Kendi örneğini gönder" düğmesi yok.
   - GitHub: README uygulama içinde biçimli, dosya listesi, "GitHub'da aç ↗".
6.5 **Desktop rehberi:** "zip hazır · Klasörü aç", 3 resimli adım (Ayarlar'ı aç → Skill yükle, zip'i sürükle → sohbette dene + örnek cümle), "Claude Desktop'ı aç", "Yükledim, tamam" (kayda "rehberle kuruldu" olarak işlenir).
6.6 **Kurulu:** filtre çipleri (Hepsi · Güncelleme var · Uygulamadan kurulan · Elle eklenmiş), satırlar (ikon, ad, sürüm, kurulma tarihi ve aracı, Aç/Kapat/Güncelle/Kaldır), "Tümünü güncelle (n)".
6.7 **2. sürüm notu (inşa edilmez):** kullanıcı örnekleri GitHub ile giriş yapılarak gönderilecek, yalnız görsel ≤5 MB + açıklama, sahibi onaylamadan yayınlanmayacak (onay kuyruğu + yönetim ekranı), şikâyet düğmesi, ileride güvenilir kullanıcılara otomatik yayın. Bunun için Supabase/Cloudflare benzeri küçük bir arka uç gerekecek.

Hatalar kullanıcı dilinde: ne oldu + ne yapmalı (ör. "İnternet yok. Bağlantını kontrol edip tekrar dene." / "Bu klasöre yazılamadı: …").
Katalog indirilemezse son indirilen kopya gösterilir (uygulama veri klasöründe önbellek).

## 7. Builder'a bırakılanlar
- Tauri eklentileri, durum yönetimi, stil yaklaşımı, klasör yapısı, test stratejisi.
- Katalog kayıt dosya biçimi ve `catalog.json` şeması (alanlar §5.2'yi karşılamalı).
- Araç algılamanın kesin yolları (§5.3 tablosu başlangıç; gerçek kurulumlarda doğrulanmalı), Claude Desktop sohbet tarafındaki menü adları ve rehber ekran görüntüleri.
- Installer türü (NSIS/MSI), uygulama içi otomatik güncelleme (Tauri updater) 1. sürüme girerse.
- Görsel kimlik ayrıntıları (taslaklardaki turuncu vurgu, Space Grotesk + Inter başlangıç noktası); logo henüz yok, yer tutucu kullanılır.
- Katalogda başlangıç içeriği: en az `anthropics/skills` içindeki skill'ler ve birkaç topluluk skill'i. **(Benim önerim, plana dahil)** ~15–20 kayıt için Türkçe açıklamaları, örnek cümleleri ve kategorileri builder yazar. Görselleri, videoları ve "sahibi denedi" işaretlerini sahibi sonradan ekler. Görseli olmayan kayıtlar kategori renginde harfli bir yer tutucuyla gösterilir.
- Plan iki repoyu da kapsar: uygulama ve katalog (günlük iş ve PR açan güncelleme akışı dahil).
