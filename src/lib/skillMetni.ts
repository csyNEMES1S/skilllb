// Katalog metinlerinin arayüz diline göre seçimi. Katalog Türkçe yayınlar; İngilizce için sıra:
// kayıttaki `en` alanı → SKILL.md'nin özgün açıklaması (`aciklamaOrijinal`, çoğunlukla İngilizce) → Türkçe metin.
import type { Dil } from "../i18n/diller";
import type { Skill } from "../katalog/sema";

const dolu = (l: string[] | undefined): l is string[] => !!l && l.length > 0;

/** Skill'in görünen metinleri seçili dilde olacak şekilde bir kopyası (Türkçede aynı nesne döner). */
export function yerelSkill(s: Skill, dil: Dil): Skill {
  if (dil === "tr") return s;
  const en = s.en ?? {};
  const orijinal = s.aciklamaOrijinal;
  return {
    ...s,
    ad: en.ad ?? s.ad,
    kisaAciklama: en.kisaAciklama ?? orijinal ?? s.kisaAciklama,
    neIseYarar: dolu(en.neIseYarar) ? en.neIseYarar : en.kisaAciklama || orijinal ? [] : s.neIseYarar,
    ornekCumleler: dolu(en.ornekCumleler) ? en.ornekCumleler : s.ornekCumleler,
  };
}

/** Örnek cümleler seçili dilde mi? Değilse arayüz "Example prompts are in Turkish" notunu gösterir. */
export function ornekCumlelerCevrili(s: Skill, dil: Dil): boolean {
  return dil === "tr" || dolu(s.en?.ornekCumleler) || s.ornekCumleler.length === 0;
}
