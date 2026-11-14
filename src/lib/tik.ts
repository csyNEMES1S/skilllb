/**
 * Çift (ya da üçlü) tıklamanın ikinci ve sonraki tıklamaları mı? Tarayıcı `detail`i tıklama sayısı olarak
 * verir; hedef öğe değişse de (ör. ilk tıklama ekranı değiştirdi) sayım sürer. Kurma, güncelleme,
 * etkinleştirme ve onay gibi dosyaya dokunan düğmeler bu tıklamaları yok sayar: ilk tıklamayla açılan
 * yeni ekranda ya da onay kutusunda aynı yere düşen ikinci tıklama istemeden iş başlatmasın.
 * Klavyeyle basışta `detail` 0'dır, etkilenmez.
 */
export function ikinciTik(e: { detail: number }): boolean {
  return e.detail > 1;
}
