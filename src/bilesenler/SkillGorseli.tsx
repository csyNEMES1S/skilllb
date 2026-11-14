import { useState } from "react";
import type { Skill } from "../katalog/sema";

/**
 * Skill'in baş harfleri: ilk kelime kısa ve büyük harfliyse (PDF, UI) olduğu gibi,
 * değilse kelimelerin baş harfleri (en çok 3).
 */
export function basHarfler(ad: string): string {
  const kelimeler = ad.trim().split(/[\s\-_&]+/).filter(Boolean);
  if (kelimeler.length === 0) return "?";
  const ilk = kelimeler[0];
  if (ilk.length <= 4 && ilk === ilk.toLocaleUpperCase("tr") && /\p{L}/u.test(ilk)) return ilk;
  if (kelimeler.length === 1) return ilk.slice(0, 3).toLocaleUpperCase("tr");
  return kelimeler
    .slice(0, 3)
    .map((k) => k[0])
    .join("")
    .toLocaleUpperCase("tr");
}

type Props = {
  skill: Skill;
  boyut?: number;
  className?: string;
  /** Kart ve vitrin gibi geniş alanlarda önce kapak görseli denenir, yoksa ikon. */
  kapak?: boolean;
};

/**
 * Skill görseli. Katalogda kapak/ikon varsa `<img>` ile gösterilir; yoksa ya da yüklenemezse
 * (onError) kategori renginde baş harfli yer tutucuya düşülür.
 */
export function SkillGorseli({ skill, boyut, className = "", kapak }: Props) {
  const kaynak = (kapak ? skill.gorseller.kapak : undefined) ?? skill.gorseller.ikon;
  const [bozuk, setBozuk] = useState<string | undefined>(undefined);
  const src = kaynak && kaynak !== bozuk ? kaynak : undefined;
  const stil = boyut ? { width: boyut, height: boyut, fontSize: Math.round(boyut * 0.36) } : undefined;
  return (
    <div className={`gorsel k-${skill.kategori} ${className}`} style={stil} aria-hidden="true">
      {src ? <img src={src} alt="" loading="lazy" decoding="async" onError={() => setBozuk(src)} /> : basHarfler(skill.ad)}
    </div>
  );
}
