# SkillLB — yapay zekâ ajanları için çalışma kuralları

Bu dosyayı Claude Code ve Google Antigravity okur. Kullanıcıyla **Türkçe** konuş (ş, ğ, ı, İ, ç, ö, ü eksiksiz).

## Proje
SkillLB, Claude Code, Claude Desktop ve Antigravity için CurseForge benzeri bir skill mağazasıdır. Tauri 2 + React 18 ile yazılır, Windows'ta tek bir exe olarak dağıtılır.
- Tasarım (ne ve neden): `docs/superpowers/specs/2026-11-14-skilllb-design.md`
- Uygulama planı (görev görev nasıl yapılacağı): `docs/superpowers/plans/2026-11-14-skilllb-uygulama.md`. Dosyanın sonundaki "zorunlu notlar" bölümünü de oku.
- Katalog planı (bitti): `docs/superpowers/plans/2026-11-14-skilllb-katalog.md`
- **Nerede kaldığımız: `DURUM.md`.** İşe başlamadan önce bu dosyayı oku. İş bitince güncelle.
- `katalog/` klasörü **ayrı bir git reposudur** (`csyNEMES1S/skilllb-katalog`). Uygulama reposuna eklenmez.

## Çalışma biçimi
1. Planda sıradaki görevi bul. O görevin "Files", "Interfaces" ve adımlarını birebir uygula. Dosya, fonksiyon ve test adlarını değiştirme.
2. Testleri önce yaz (TDD): testi yaz, kırmızı olduğunu gör, kodu yaz, yeşil olduğunu gör.
3. Her görevi kendi commit'iyle bitir. Commit mesajı planda yazandır. Push yapma.
4. Görev bitince `DURUM.md`'deki tabloyu güncelle.

## Komutlar (Windows)
- Rust testleri: `cargo test --manifest-path src-tauri/Cargo.toml`. cargo PATH'te yoksa önce şunu çalıştır:
  - PowerShell: `$env:PATH = "$env:USERPROFILE\.cargo\bin;$env:PATH"`
  - Bash: `export PATH="$PATH:$HOME/.cargo/bin"`
- Arayüz testleri: `npx vitest run`. Tip denetimi: `npx tsc --noEmit`.
- Uygulamayı çalıştırma: `npm run tauri dev`
- **`cargo clean` yapma.** Disk alanı az, ilk derleme ~12 dakika sürüyor.

## Kesin kurallar
- Testlerde yalnızca geçici klasör kullan (`tempfile::TempDir` ya da vitest'te sahte `api`). Kullanıcının gerçek `%USERPROFILE%\.claude` ve `%USERPROFILE%\.gemini` klasörlerine **asla yazma**.
- Dosyaya yazan, taşıyan ya da silen her Rust kodu önce `yol.rs` içindeki `gercek_alt_yol` kontrolünden geçer. Bu korumaları gevşetme.
- Kullanıcıya görünen bütün metinler `src/i18n/tr.ts` (kaynak dil) ve `src/i18n/en.ts` dosyalarında durur. Yeni metin iki dosyaya da eklenir; yeni dil eklemek için `docs/YENI-DIL.md`.
- GitHub'a push, repo oluşturma, sürüm yayınlama gibi geri alınamaz ya da dışarıya açık işlerden önce kullanıcıya sor.
- Sırları (token, parola) dosyalara yazma.
