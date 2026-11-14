import { en } from "../i18n/en";
import { KATEGORILER, type Skill } from "../katalog/sema";

/** Türkçe büyük-küçük harf ve aksan duyarsız biçim ("İ"/"I"/"ı" → "i", "ş" → "s"...). */
export function normallestir(m: string): string {
  return m.toLocaleLowerCase("tr").normalize("NFD").replace(/\p{M}/gu, "").replace(/ı/g, "i");
}

/** Kategori adları her dilde aranır (Türkçe katalog adı ve İngilizce ad). */
const kategoriAdi = new Map<string, string>(KATEGORILER.map((k) => [k.id, `${k.ad} ${en.kategoriAdlari[k.id]}`]));

/** Ad, kısa açıklama (İngilizce metinler dahil) ve kategori adında yerel arama. Bütün kelimeler eşleşmeli; adında geçenler önce gelir. */
export function ara(skills: Skill[], q: string): Skill[] {
  const kelimeler = normallestir(q).split(/\s+/).filter(Boolean);
  if (kelimeler.length === 0) return skills;
  const adda: Skill[] = [];
  const digerleri: Skill[] = [];
  for (const s of skills) {
    const ad = normallestir([s.ad, s.en?.ad].filter(Boolean).join(" "));
    const aciklama = normallestir([s.kisaAciklama, s.en?.kisaAciklama, s.aciklamaOrijinal].filter(Boolean).join(" "));
    const metin = `${ad} ${aciklama} ${normallestir(kategoriAdi.get(s.kategori) ?? "")}`;
    if (!kelimeler.every((k) => metin.includes(k))) continue;
    (kelimeler.some((k) => ad.includes(k)) ? adda : digerleri).push(s);
  }
  return [...adda, ...digerleri];
}
