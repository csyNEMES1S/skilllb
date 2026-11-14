# SkillLB

**SkillLB, Claude ve Antigravity için skill'leri tek tıkla bulup kurmanı sağlayan ücretsiz bir Windows uygulamasıdır.**

Oyunlardaki mod mağazalarına benzer: skill'leri bir vitrinde gezersin, ne işe yaradıklarını Türkçe okursun, beğendiğini kurarsın. Sonra aynı yerden güncellersin, kapatırsın ya da kaldırırsın.

## Ne işe yarar?

- **Skill bulmayı kolaylaştırır.** GitHub'da repo aramana gerek kalmaz; skill'ler kategorilere ayrılmış, açıklamalı ve örnek cümleli olarak önüne gelir.
- **Tek tıkla kurar.** Skill'i doğru klasöre senin yerine koyar. Komut satırı ya da klasör kopyalama yok.
- **Kurduklarını yönetir.** Yeni sürüm çıkınca "Güncelle" düğmesi belirir; bir skill'i silmeden kapatabilir ya da tamamen kaldırabilirsin.
- **Ne kurduğunu gösterir.** Her skill'in lisansını, kaynağını, betik çalıştırıp çalıştırmadığını ve internete bağlanıp bağlanmadığını kurmadan önce görürsün.

## Skill nedir?

Skill, bir yapay zekâ aracına yeni bir iş öğreten küçük bir klasördür. İçinde talimatlar (`SKILL.md`) ve bazen yardımcı dosyalar bulunur. Örneğin bir skill Claude'a PDF birleştirmeyi, bir başkası düzgün bir Excel tablosu hazırlamayı öğretir. Skill'i bir kez kurarsın, sonra Claude'a normal bir cümleyle ne istediğini yazman yeterli olur.

## Nasıl kurulur?

1. **İndir.** [Releases sayfasından](https://github.com/csyNEMES1S/skilllb/releases/latest) `SkillLB_..._x64-setup.exe` dosyasını indir. Windows 10 ve 11 (64 bit) desteklenir.
2. **Windows uyarısını geç.** Kurulum dosyasını çalıştırdığında mavi bir "Windows bilgisayarınızı korudu" penceresi çıkabilir. **Ek bilgi**'ye, ardından **Yine de çalıştır**'a bas. Ayrıntı ve resimler [aşağıda](#windows-uyarısı-çıkarsa).
3. **Aç.** Kurulum bitince SkillLB'yi başlat. Uygulama bilgisayarındaki Claude ve Antigravity'yi kendisi arar.
4. **Aracını seç.** "Skill'leri nereye kuralım?" ekranında kullandığın aracın yanındaki **Seç**'e, sonra **Devam**'a bas. Aracın bulunamadıysa **Klasör seç** ile yerini kendin gösterebilirsin. Bu seçimi sonra sağ üstteki "Kurulacak yer" menüsünden istediğin zaman değiştirebilirsin.
5. **Bir skill'e tıkla.** **Keşfet** ekranında gez ya da üstteki arama kutusuna yaz (kısayol: Ctrl+K). Skill sayfasında ne işe yaradığını ve nasıl kullanılacağını oku.
6. **Kur'a bas.** Skill birkaç saniye içinde kurulur.
7. **Claude'u yeniden aç.** Claude, skill'leri açılırken okur; yeni skill'i görmesi için Claude'u kapatıp yeniden aç. Antigravity kullanıyorsan sağ paneldeki **Customizations** menüsünden skill'in açık olduğunu kontrol et.

Sonra skill sayfasındaki "Şunlardan birini yazabilirsin" bölümünden bir örnek cümleyi kopyalayıp Claude'a yazarak hemen deneyebilirsin.

## Ekran görüntüleri

**Keşfet:** öne çıkan skill'ler, haftanın skill'i ve kategoriler.

![Keşfet ekranı](docs/gorseller/kesfet.png)

**Skill sayfası:** ne işe yaradığı, nasıl kullanılacağı, lisansı, kaynağı ve güvenlik özeti.

![Skill sayfası](docs/gorseller/skill-sayfasi.png)

**Kurulu:** kurduğun skill'leri aç, kapat, güncelle ya da kaldır.

![Kurulu ekranı](docs/gorseller/kurulu.png)

## Windows uyarısı çıkarsa

> *"Windows bilgisayarınızı korudu" uyarısı çıkarsa → **Ek bilgi** → **Yine de çalıştır**.*

Bu uyarı, uygulama dijital olarak imzalanmadığı için çıkar (imza sertifikası ücretli). Virüs olduğu anlamına gelmez. SkillLB'nin kaynak kodunun tamamı bu repoda açık; istersen inceleyebilir ya da kendin derleyebilirsin.

![1. adım: Ek bilgi](docs/gorseller/smartscreen-1.png)

![2. adım: Yine de çalıştır](docs/gorseller/smartscreen-2.png)

## Desteklenen araçlar

SkillLB ilk açılışta bilgisayarındaki araçları kendisi bulur. Bulamazsa **Klasör seç** ile yeri sen gösterebilirsin.

| Araç | Kurulum | Skill'in kurulduğu klasör |
|---|---|---|
| Claude Code | Tek tık | `%USERPROFILE%\.claude\skills\<skill>\` |
| Claude Desktop, Code sekmesi | Tek tık | Claude Code ile aynı: `%USERPROFILE%\.claude\skills\<skill>\` |
| Claude Desktop, sohbet | Rehberli | Claude'un kendi deposu (dışarıdan yazılamaz) |
| Antigravity | Tek tık | `%USERPROFILE%\.gemini\config\skills\<skill>\` |

**Claude Code ve Claude Desktop'ın Code sekmesi aynı klasörü kullanır**, yani bir kez kurman ikisi için de yeter.

**Claude Desktop'ın sohbet tarafı** için SkillLB skill'i bir zip dosyası olarak hazırlar ve sana üç adımlık bir rehber gösterir: Claude Desktop'ta Ayarlar'ı aç, "Skill yükle"ye basıp zip'i sürükle, skill'i açıp sohbette dene. SkillLB bu depoyu okuyamadığı için bu skill'ler Kurulu ekranında "Rehberli" etiketiyle görünür.

SkillLB araçları şu yerlerde arar:

- **Claude Code:** `%USERPROFILE%\.claude` klasörü ya da PATH'te `claude` komutu
- **Claude Desktop:** `%LOCALAPPDATA%\AnthropicClaude`, `%APPDATA%\Claude` ya da Microsoft Store sürümü (`%LOCALAPPDATA%\Packages\Claude_pzs8sxrjxfjjc`)
- **Antigravity:** `%USERPROFILE%\.gemini`, `%LOCALAPPDATA%\Programs\Antigravity` ya da `%LOCALAPPDATA%\Programs\Antigravity IDE`

## Arkadaşınla skill listesi paylaş

Kurduğun skill'leri bir arkadaşına önermek istersen **Kurulu** ekranındaki **Listemi paylaş** düğmesine bas, listeye girecek skill'leri seç, istersen listeye bir ad ver ve **Bağlantıyı kopyala**'ya bas. Arkadaşın bağlantıya tıklayınca listedeki skill'leri bir web sayfasında görür; **SkillLB'de aç** ile liste uygulamada açılır. Bağlantıyı açmak tek başına hiçbir şey kurmaz: **Hepsini kur** düğmesine basıp onay verince listedeki skill'ler kurulur (zaten kurulu olanlar atlanır). SkillLB onda kurulu değilse aynı sayfadaki **SkillLB'yi indir** ile indirebilir.

Bağlantı uygulamayı açmazsa, **Kurulu** ekranındaki "Sana gönderilen bir liste bağlantısını aç" alanına bağlantıyı yapıştırıp **Listeyi aç**'a basabilirsin.

Bağlantıda yalnız skill'lerin kimlikleri ve listenin adı bulunur. Kurulum her zaman SkillLB'nin kendi kataloğundan yapılır; bağlantı katalog dışından bir dosya kurduramaz.

## Dil desteği

SkillLB'nin arayüzü **Türkçe** ve **İngilizce** kullanılabilir. İlk açılışta bilgisayarının diline göre seçilir; değiştirmek için sağ üstteki dil menüsünü (**TR · Türkçe** / **EN · English**) kullan. Aynı menü araç seçimi ekranında da bulunur. Skill açıklamaları katalogda Türkçe yazılır; İngilizce metni olmayan skill'lerde skill'in kendi özgün açıklaması gösterilir.

Uygulamayı kendi diline çevirmek istersen [yeni dil ekleme rehberine](docs/YENI-DIL.md) bak.

## Güvenli mi?

- **Yalnız katalogdaki skill'ler kurulur.** SkillLB rastgele bir adresten dosya indirmez. Kataloğa giren her skill tek tek incelenerek eklenir.
- **Dosyalar kaynağından, sabit sürümle gelir.** Skill dosyaları skill'in kendi GitHub reposundan, katalogda sabitlenmiş belirli bir sürümden (commit) indirilir. Skill yazarı reposunu değiştirse bile bu değişiklik, katalogda incelenip onaylanmadan sana ulaşmaz.
- **Senin klasörlerin silinmez.** Skill klasöründe SkillLB'nin kurmadığı, aynı adlı bir klasör varsa SkillLB üzerine yazmadan önce sana sorar. Böyle bir klasörü kaldırdığında ya da onayınla üzerine kurduğunda klasör silinmez, SkillLB'nin yedek klasörüne taşınır. Kurulu ekranındaki **Yedekleri göster** ile geri alabilirsin.
- **Ne çalıştığını görürsün.** Her skill sayfasındaki "Güvenlik" kutusu, skill'in betik (çalıştırılabilir dosya) içerip içermediğini ve internete bağlandığına dair bir iz olup olmadığını özetler. **Dosyaları gör** ile dosya listesine de bakabilirsin.
- **Kataloğa alınırken kontrol edilir.** Her skill'in lisansı ve içeriği kataloğa eklenmeden önce gözden geçirilir. Gizli ağ çağrısı yapan, kimlik bilgisi okuyan ya da işiyle ilgisiz talimatlar içeren skill'ler kabul edilmez.
- SkillLB yalnız skill klasörlerine ve kendi veri klasörüne yazar; bilgisayarındaki başka dosyalara dokunmaz.

## Sık sorulan sorular

**Skill kurdum ama Claude görmüyor.**
Claude skill'leri açılırken okur. Claude'u (Claude Code oturumunu ya da Claude Desktop'ı) tamamen kapatıp yeniden aç. Claude Desktop'ın sohbet tarafını kullanıyorsan skill'i rehberdeki adımlarla ayrıca yüklemen gerekir.

**Antigravity'de skill'i nerede görürüm?**
Antigravity'de sağ paneldeki **Customizations** menüsünde. Skill'in orada açık olduğundan emin ol.

**Bir skill'i nasıl kaldırırım?**
Üstteki **Kurulu** sekmesine geç, skill'in yanındaki **Kaldır**'a bas ve onayla. Silmeden geçici olarak devre dışı bırakmak istersen **Kapat**'a bas; **Aç** ile geri gelir. Rehberle Claude Desktop sohbetine eklediğin bir skill'i kaldırırken SkillLB, Claude'da nasıl kaldıracağını adım adım gösterir.

**Listede olmayan bir skill önermek istiyorum.**
Katalog ayrı bir repoda tutulur: [csyNEMES1S/skilllb-katalog](https://github.com/csyNEMES1S/skilllb-katalog). Orada bir Issue açarak skill önerebilir ya da kaydı kendin ekleyip Pull Request gönderebilirsin.

**Elle kurduğum skill'ler ne olacak?**
SkillLB onları Kurulu ekranında "Elle eklenmiş" etiketiyle gösterir. Onlara dokunmaz; kaldırırsan da silinmez, yedeğe taşınır.

**İnternet yokken çalışır mı?**
Kurulu skill'lerin çalışmaya devam eder. SkillLB de son indirdiği kataloğu gösterir; yeni skill kurmak için internet gerekir.

## Katkı / geliştirme

Hata bildirmek ya da öneride bulunmak için [Issue aç](https://github.com/csyNEMES1S/skilllb/issues). Kod katkısı için Pull Request gönderebilirsin.

### Gereksinimler

- [Node.js 22](https://nodejs.org/)
- [Rust (stable)](https://rustup.rs/)
- Windows'ta [Visual Studio Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/) ("C++ ile masaüstü geliştirme" iş yükü)
- WebView2 (Windows 10/11'de genelde hazır gelir)

### Çalıştırma

```sh
npm ci
npm run tauri dev
```

İlk derleme Rust bağımlılıkları yüzünden birkaç dakika sürebilir.

### Testler

```sh
npx vitest run
npx tsc --noEmit
cargo test --manifest-path src-tauri/Cargo.toml
```

Sırasıyla arayüz testleri, tip denetimi ve Rust testleri. Testler yalnız geçici klasörler kullanır; gerçek `.claude` ya da `.gemini` klasörlerine yazmaz.

### Kurulum dosyası üretme

```sh
npm run tauri build
```

Kurulum dosyası `src-tauri/target/release/bundle/nsis/` altında oluşur. `v` ile başlayan bir etiket (ör. `v0.1.0`) gönderildiğinde GitHub Actions exe'yi derleyip taslak bir Release oluşturur.

### Proje yapısı

- `src/`: arayüz (React + TypeScript). Kullanıcıya görünen bütün metinler `src/i18n/` altındadır.
- `src-tauri/`: dosya indirme, kurma ve kaldırma işlerini yapan Rust tarafı (Tauri 2).
- Kataloğun kendisi ayrı repodadır: [csyNEMES1S/skilllb-katalog](https://github.com/csyNEMES1S/skilllb-katalog).

Tasarım belgeleri `docs/superpowers/` altında, yapay zekâ kod asistanları için çalışma kuralları `AGENTS.md` dosyasındadır.

## Lisans

Uygulama kodu [MIT](LICENSE) lisanslıdır. Skill'ler bu repoda barındırılmaz; her skill'in lisansı SkillLB'deki skill sayfasında ve kendi kaynak reposunda yazar.

SkillLB bağımsız bir projedir. **Anthropic veya Google ile resmi bir bağı yoktur.** Claude, Anthropic'in; Antigravity, Google'ın markasıdır.
