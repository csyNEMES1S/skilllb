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
  - **Günlük keşif** (`katalog/.github/workflows/kesif.yml`, her gün 09:00 TR): önce `katalog/kesif-kuyruk.txt`'den (bilgisayardaki 876 skill'lik indeksten çıkan 681 aday; ruflo `$agent-*` sarmalayıcıları ve iç skill'ler hariç, ruflo eklentileri sonda), kuyruk bitince GitHub aramasından en çok 10 aday alır; metinleri GitHub Models ile Türkçeye çevirir (`models: read`; çeviri olmazsa İngilizce kalır), taslak kayıtlarla tek PR açar. Kullanıcı her gün PR'ı birleştirir (GitHub katkısı da sayılır). Açık keşif PR'ı varken yenisi açılmaz. GitHub Models çevirisi Actions'ta henüz hiç çalışmadı: ilk PR'da taslakların ilk satırına bak ("makine çevirisi" mi). Elle: `npm run kesif -- --kuyruk kesif-kuyruk.txt`.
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
0. Push bekleyenler (kullanıcı onayıyla): `katalog` (2 commit) ve profil README'si (`projelerim/github-profil`, 1 commit). Katalog push'undan sonra Actions'ta "Günlük derleme"nin yeşil bittiğini gör, "Günlük keşif"i bir kez elle çalıştır (`gh workflow run kesif.yml -R csyNEMES1S/skilllb-katalog`).
   - Video izleme kuruldu (2026-11-15): `%USERPROFILE%\video-izleme\isle.ps1`, linkler `%OneDrive%\video-izleme\linkler.txt`, Görev Zamanlayıcı "Video izleme" (saatlik, gizli), skill `~/.claude/skills/video-ozet`. yt-dlp Python 3.12'de (3.13 kurulumu bozuk). whisper.cpp ASCII olmayan mutlak yolları açamıyor; betik göreli yol kullanıyor.
   - Profil: Instagram iki farklı kullanıcı adıyla geçiyor (`omerasafsrl` / `omerasafsrll`); kullanıcıya sorulacak.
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
