// Testler Türkçe metinlerle yazıldı: jsdom'un varsayılan "en-US" dili yerine "tr-TR" kullanılır.
// Dil seçimini sınayan testler `varsayilanDil` işlevini doğrudan çağırır ya da depodaki `dil`i değiştirir.
Object.defineProperty(window.navigator, "language", { value: "tr-TR", configurable: true });
