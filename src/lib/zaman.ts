// Tarih biçimleri: skill sayfasındaki "3 gün önce" ve Kurulu ekranındaki "10 Kas 2026".

const BIRIMLER: [Intl.RelativeTimeFormatUnit, number][] = [
  ["year", 365 * 24 * 3600],
  ["month", 30 * 24 * 3600],
  ["week", 7 * 24 * 3600],
  ["day", 24 * 3600],
  ["hour", 3600],
  ["minute", 60],
];

/** ISO tarihin şimdiye göre Türkçe göreli hâli ("3 gün önce", "dün", "geçen ay"). Geçersiz tarihte boş metin. */
export function goreliZaman(iso: string, simdi: Date = new Date()): string {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return "";
  const fark = Math.round((t - simdi.getTime()) / 1000);
  const rtf = new Intl.RelativeTimeFormat("tr", { numeric: "auto" });
  for (const [birim, saniye] of BIRIMLER) {
    if (Math.abs(fark) >= saniye) return rtf.format(Math.trunc(fark / saniye), birim);
  }
  return rtf.format(0, "second");
}

/** "10 Kas 2026" biçiminde kısa tarih. Geçersiz tarihte boş metin. */
export function kisaTarih(iso: string): string {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return "";
  return new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short", year: "numeric" }).format(new Date(t));
}
