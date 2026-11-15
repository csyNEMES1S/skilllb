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
  - Yayındaki sürümde 62 skill var. **Yerelde 98 skill** (commit `ab0b8f2`, 2026-11-15) — henüz push edilmedi: `cd katalog; git push origin main`.
  - 2026-11-15 eklenenler: bilgisayardaki skill'ler (avenoxai/avenoxskills, supabase, brag, tutor, ponytail, find-skills, trailofbits, owasp ...), raporlardaki adaylar (handoff, diagnosing-bugs, vibe-learn, video-watch, caveman ...) ve 6 güvenlik raporlama skill'i. Reddedilenler gerekçeleriyle `katalog/kesif-haric.txt` içinde.
  - **Haftalık keşif** (`katalog/.github/workflows/kesif.yml`, her pazartesi): GitHub'da açık lisanslı yeni skill'leri bulur, taslak kayıtlarla tek PR açar; sahibi Türkçeleştirip birleştirir. Elle: `npm run kesif` / `npm run kesif -- --yerel ~/.agents/.skill-lock.json`.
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
0. Katalog commit'ini push et (`cd katalog; git push origin main`), sonra Actions'ta "Günlük derleme"nin yeşil bittiğini gör. Ardından kullanıcının istediği sıra: (1) video izleme kurulumu (yt-dlp, ffmpeg, whisper.cpp, linkler.txt, zamanlanmış görev; plan `projelerim/arastirma/2026-11-15-repo-arastirmasi.md` "Video izleme"), (3) GitHub profilini düzenleme.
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
