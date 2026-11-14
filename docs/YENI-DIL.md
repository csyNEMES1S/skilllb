# SkillLB'ye yeni bir dil ekleme

SkillLB'nin arayüzü şimdilik Türkçe ve İngilizce. Yeni bir dil eklemek için tek bir dosya çevirmen yeter. Programlama bilmen gerekmez; bir metin düzenleyici ve GitHub hesabı yeterli.

Çeviri uygulama çalışırken bir servisle yapılmaz. Her dil, önceden çevrilmiş bir dosya olarak gelir.

## Adımlar

1. **Dilin kodunu bul.** İki harfli kodu kullan: Almanca `de`, Fransızca `fr`, İspanyolca `es` gibi.

2. **İngilizce dosyayı kopyala.** `src/i18n/en.ts` dosyasını aynı klasöre kopyala ve adını kendi dilinin koduyla değiştir. Örnek: `src/i18n/de.ts`.

3. **Dosyanın başını düzelt.** Dosyadaki şu satırı:
   ```ts
   export const en: Metinler = {
   ```
   kendi dilinin koduyla değiştir:
   ```ts
   export const de: Metinler = {
   ```

4. **Metinleri çevir.** Yalnız tırnak içindeki metinleri çevir. Şunlara dokunma:
   - İki noktadan önceki adlar (`kur:`, `baslik:` gibi). Bunlar anahtardır, her dilde aynı kalır.
   - `${n}`, `${ad}` gibi parçalar. Uygulama bunların yerine sayı ya da ad yazar. Cümlede istediğin yere taşıyabilirsin ama silme.
   - `✓`, `▾`, `↗` gibi işaretler. İstersen yerlerini değiştirebilirsin.

   Bazı metinler küçük işlevdir. Örneğin:
   ```ts
   kurulu: (n: number) => `Installed (${n})`,
   ```
   Burada yalnız ters tırnak (`` ` ``) içindeki metni çevir: `` `Installiert (${n})` ``.

5. **Dili listeye ekle.** `src/i18n/diller.ts` dosyasında iki yere ekleme yap:
   ```ts
   import { de } from "./de";
   ```
   ```ts
   export const DILLER = [
     { kod: "tr", ad: "Türkçe" },
     { kod: "en", ad: "English" },
     { kod: "de", ad: "Deutsch" },
   ] as const;

   const METINLER: Record<Dil, Metinler> = { tr, en, de };
   ```
   `ad` alanına dilin kendi dilindeki adını yaz.

6. **Rust tarafına dili tanıt.** `src-tauri/src/ayarlar.rs` dosyasındaki listeye kodu ekle. Böylece seçilen dil kaydedilir:
   ```rust
   pub const DILLER: [&str; 3] = ["tr", "en", "de"];
   ```

7. **Denetle.** Bilgisayarında Node.js varsa şu iki komutu çalıştır:
   ```
   npx tsc --noEmit
   npx vitest run
   ```
   Bir anahtarı unuttuysan ya da yanlışlıkla sildiysen ilk komut hangi satır olduğunu söyler.

8. **PR aç.** Değişikliklerini GitHub'da bir pull request olarak gönder. Açıklamaya hangi dili eklediğini yaz.

## Bilmen gerekenler

- **Hata mesajları:** Uygulamanın arka planından gelen hata mesajları Türkçedir. Senin dilinde, dosyadaki `hatalar.turler` bölümünde çevirdiğin genel metin gösterilir. Türkçe ayrıntı yanında parantez içinde durur.
- **Skill açıklamaları:** Katalogdaki skill açıklamaları Türkçe yazılır. Türkçe dışındaki bütün dillerde skill'ler İngilizce metinle görünür: önce katalog sahibinin yazdığı İngilizce metin, o yoksa skill'in kendi (çoğunlukla İngilizce) açıklaması kullanılır. Bu sıra `src/lib/skillMetni.ts` dosyasında belirlenir.
- **Kategori adları:** Dosyadaki `kategoriAdlari` bölümünde çevrilir.
