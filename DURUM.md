# SkillLB — Durum

Son güncelleme: 2026-11-15, gece.

## Antigravity'de nasıl devam edilir (kullanıcı için)
1. Antigravity'yi aç ve **bu projenin klasörünü** (reponun kökü) aç.
2. Model olarak Claude'u seç (ör. Claude Sonnet/Opus). Ajan modunu kullan.
3. Şunu yaz:
   > AGENTS.md ve DURUM.md dosyalarını oku. DURUM.md'deki "Sıradaki işler" listesinden devam et. Her görevden sonra DURUM.md'yi güncelle.
4. Ajan bir şeyi GitHub'a yüklemek (push) ya da sürüm yayınlamak isterse önce sana soracak. Bu normal.

## Genel durum
- **Katalog** (`katalog/`, ayrı repo `csyNEMES1S/skilllb-katalog`): yayında. https://csynemes1s.github.io/skilllb-katalog/catalog.json
  - Yayındaki sürümde 62 skill var. Yerelde push edilmemiş tek commit: 7d68f64 (liste.html sertleştirmesi).
- **Uygulama** (bu repo, henüz GitHub'da yok): Görev 0–13 bitti ve incelendi. 123 arayüz testi ve 122 Rust testi geçiyor. `npm run tauri build` çalışıyor: `src-tauri/target/release/bundle/nsis/SkillLB_0.1.0_x64-setup.exe` (3,34 MiB). Release exe yayındaki katalogla açılıyor, görseller yükleniyor.

| Görev | Durum |
|---|---|
| 0–8 | ✅ bitti ve incelendi |
| 9 Skill sayfası + Desktop rehberi | ✅ incelendi (9–10 toplu: a1dbbe1 + ek commit) |
| 10 Kurulu ekranı | ✅ incelendi (9–10 toplu) |
| 11 README, LICENSE, sürüm iş akışı | ✅ exe derlendi; release exe açılıp Keşfet denendi (Kapat/Aç elle denenmedi, aşağıya bak) |
| 12 Skill listesi paylaşma | ✅ incelendi (920fa10; katalog 7d68f64) |
| 13 Çok dilli arayüz (TR + EN) | ✅ incelendi |

## Sıradaki işler (sırayla)
1. **Kullanıcı onayıyla** katalog reposundaki yeni commit'i (7d68f64, liste.html sertleştirmesi) push et.
2. **Kullanıcı onayıyla** uygulama reposunu oluştur ve ilk sürümü etiketle:
   - `git branch -m master main` (dal `master` ise)
   - `gh repo create csyNEMES1S/skilllb --public --source . --push`
   - `git tag v0.1.0`, `git push origin v0.1.0`. Release taslak oluşur, yayınlamayı kullanıcı yapar.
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
