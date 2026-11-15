# SkillLB — Durum

Son güncelleme: 2026-11-15, öğlen.

## Antigravity'de nasıl devam edilir (kullanıcı için)
1. Antigravity'yi aç ve **bu projenin klasörünü** (reponun kökü) aç.
2. Model olarak Claude'u seç (ör. Claude Sonnet/Opus). Ajan modunu kullan.
3. Şunu yaz:
   > AGENTS.md ve DURUM.md dosyalarını oku. DURUM.md'deki "Sıradaki işler" listesinden devam et. Her görevden sonra DURUM.md'yi güncelle.
4. Ajan bir şeyi GitHub'a yüklemek (push) ya da sürüm yayınlamak isterse önce sana soracak. Bu normal.

## Genel durum
- **Katalog** (`katalog/`, ayrı repo `csyNEMES1S/skilllb-katalog`): yayında. https://csynemes1s.github.io/skilllb-katalog/catalog.json
  - Yayındaki sürümde 62 skill var. **Yerelde 98 skill** (commit'ler `ab0b8f2`, `c285abc`, 2026-11-15) — henüz push edilmedi: `cd katalog; git push origin main`.
  - 2026-11-15 eklenenler: bilgisayardaki skill'ler (avenoxai/avenoxskills, supabase, brag, tutor, ponytail, find-skills, trailofbits, owasp ...), raporlardaki adaylar (handoff, diagnosing-bugs, vibe-learn, video-watch, caveman ...) ve 6 güvenlik raporlama skill'i. Reddedilenler gerekçeleriyle `katalog/kesif-haric.txt` içinde.
  - **Günlük keşif** (`katalog/.github/workflows/kesif.yml`, her gün 09:00 TR): önce `katalog/kesif-kuyruk.txt`'den (bilgisayardaki 876 skill'lik indeksten çıkan 681 aday; ruflo `$agent-*` sarmalayıcıları ve iç skill'ler hariç, ruflo eklentileri sonda), kuyruk bitince GitHub aramasından en çok 10 aday alır; taslak kayıtlarla tek PR açar. Çeviri yerelde: Görev Zamanlayıcı "SkillLB çeviri" her gün 10:00'da `%USERPROFILE%\skilllb-cevir\cevir.ps1`'i çalıştırır; açık keşif PR'ındaki taslakları `npm run cevir` (Claude haiku, tek istek, ~5 bin token) ile Türkçeye çevirip aynı dala push eder (günlük: `skilllb-cevir\gunluk.txt`). GitHub Models 2026-07-30'da kapandığı için Actions'ta çeviri yok. Kullanıcı her gün PR'ı birleştirir (GitHub katkısı da sayılır). Açık keşif PR'ı varken yenisi açılmaz. İlk keşif PR'ı #5 (2026-11-15, 10 skill), kuyruk 671. Elle: `npm run kesif -- --kuyruk kesif-kuyruk.txt`.
  - Kullanıcının kendi skill'i `hackatomy-studyo` için public repo açıldı: https://github.com/csyNEMES1S/skills (yerelde `projelerim/skills`).
- **Uygulama** (repo `csyNEMES1S/skilllb`, public): v0.1.0 etiketlendi. GitHub sürüm işi exe'yi derledi, Releases'ta **taslak** olarak duruyor. Yayınlamayı kullanıcı yapacak. Görev 0–13 bitti ve incelendi. 123 arayüz testi ve 122 Rust testi geçiyor. `npm run tauri build` çalışıyor: `src-tauri/target/release/bundle/nsis/SkillLB_0.1.0_x64-setup.exe` (3,34 MiB). Release exe yayındaki katalogla açılıyor, görseller yükleniyor.

| Görev | Durum |
|---|---|
| 0–8 | ✅ bitti ve incelendi |
| 9 Skill sayfası + Desktop rehberi | ✅ incelendi (9–10 toplu: a1dbbe1 + ek commit) |
| 10 Kurulu ekranı | ✅ incelendi (9–10 toplu) |
| 11 README, LICENSE, sürüm iş akışı | ✅ exe derlendi; release exe açılıp Keşfet denendi (Kapat/Aç elle denenmedi, aşağıya bak) |
| 12 Skill listesi paylaşma | ✅ incelendi (920fa10; katalog 7d68f64) |
| 13 Çok dilli arayüz (TR + EN) | ✅ incelendi |

## Sıradaki işler (sırayla)
0. Katalog (98 skill yayında), profil README'si push edildi (2026-11-15). Arkadaşa paylaşım: masaüstünde `omer-tum-skillleri.zip` (53 skill + 16 eklenti; `kur.bat` çift tıkla, Claude Code ve Antigravity'ye kurar, eklentilerin açık/kapalı durumu korunur; sahte klasörde denendi). Paket yeniden üretilecekse: `~/.claude/skills` (synced ve video-ozet hariç, `cp -rL`) + `installed_plugins.json`/`settings.json`'dan eklentiler.txt.
   - Video izleme kuruldu (2026-11-15): `%USERPROFILE%\video-izleme\isle.ps1`, linkler `%OneDrive%\video-izleme\linkler.txt`, Görev Zamanlayıcı "Video izleme" (saatlik, gizli), skill `~/.claude/skills/video-ozet`. yt-dlp Python 3.12'de (3.13 kurulumu bozuk). whisper.cpp ASCII olmayan mutlak yolları açamıyor; betik göreli yol kullanıyor.
1. Kullanıcı Releases'taki v0.1.0 taslağını yayınlar.
2. 2. sürüm için fikirler: kullanıcı örnekleri ve onay kuyruğu, kod imzalama, klasör seçimini Rust tarafına almak (`ozel_yol_sec`).
3. Elle denenmemiş maddeler (kullanıcı isterse): Kurulu ekranında Kapat/Aç/Kaldır, Antigravity'ye kurulum, çevrimdışı şeridi. 2026-11-15 denemesinde `slack-gif-creator` artık kurulu değildi (Kurulu (0)), bu yüzden yeni bir skill kurulmadan Kapat/Aç denenemedi; bu akışlar Rust testleriyle kapsanıyor.

## Kararlar (özet)
- Güncellemeler onaylı gelir: katalogda PR açılır, sahibi birleştirir.
- Yalnızca katalogdaki skill'ler, katalogdaki sürümüyle birebir kurulabilir. Bu kural Rust tarafında zorunlu tutuluyor.
- SkillLB'nin kurmadığı klasörler silinmez, `veri/yedek` klasörüne taşınır.
- Skill siteleri kazınmaz. Kaynak yalnızca GitHub'dır. Lisansı açık olmayan, gizli ağ çağrısı yapan ya da ayar dosyalarına yazan skill'ler kataloğa alınmaz.
- Kullanıcı örnekleri ve onay sistemi 2. sürümde gelecek.
- Çeviri çalışma anında yapılmaz. Diller önceden çevrilmiş dosyalar olarak gelir (Görev 13).

## Açık işler (küçük)
- Sertleştirme: klasör seçimi Rust tarafına alınmalı (`ozel_yol_sec(hedef)` komutu).
