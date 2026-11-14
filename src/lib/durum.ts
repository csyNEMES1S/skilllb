import type { Hedef, KurulumKaydi } from "../api/tauri";
import type { Skill } from "../katalog/sema";

export type KartDurumu = "kur" | "kurulu" | "guncelle" | "kapali" | "rehberli";

export function kartDurumu(s: Skill, kayitlar: KurulumKaydi[], hedef: Hedef): KartDurumu {
  const k = kayitlar.find((x) => x.skill_id === s.id && x.hedef === hedef);
  if (!k) return "kur";
  if (k.durum === "kapali") return "kapali";
  if (k.durum === "rehberli") return "rehberli";
  return k.sha === s.kaynak.sha ? "kurulu" : "guncelle";
}

/** Katalogda daha yeni sürümü olan etkin kayıtların sayısı (hedef başına ayrı sayılır). Rehberli ve kapalı kayıtlar sayılmaz. */
export function guncellemeSayisi(skills: Skill[], kayitlar: KurulumKaydi[]): number {
  const shalar = new Map(skills.map((s) => [s.id, s.kaynak.sha]));
  return kayitlar.filter((k) => {
    const sha = shalar.get(k.skill_id);
    return k.durum === "etkin" && sha !== undefined && sha !== k.sha;
  }).length;
}
