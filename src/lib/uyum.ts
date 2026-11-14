import type { Hedef } from "../api/tauri";
import type { Metinler } from "../i18n/tr";
import type { Skill, Uyum } from "../katalog/sema";

/** Claude Desktop sohbet tarafı, Claude uyumluluğunu kullanır. */
export function uyum(s: Skill, hedef: Hedef): Uyum {
  return hedef === "antigravity" ? s.uyumluluk.antigravity : s.uyumluluk.claude;
}

/**
 * Seçili hedef için kullanım adımları. Kayıtta adım yoksa (ya da liste boşsa) varsayılan adımlar döner.
 * Sohbet tarafında kurulum rehberle yapıldığı için her zaman sohbet varsayılanları gösterilir.
 */
export function kullanimAdimlari(s: Skill, hedef: Hedef, t: Metinler): string[] {
  if (hedef === "claude-sohbet") return [...t.varsayilanAdimlar["claude-sohbet"]];
  const kendi = s.nasilKullanilir[hedef];
  return kendi && kendi.length > 0 ? kendi : [...t.varsayilanAdimlar[hedef]];
}

export type RozetBilgisi = { metin: string; renk: "kirmizi" | "mavi" | "soluk"; title?: string };

/**
 * Karttaki uyumluluk rozeti (tasarım §5.5). Seçili hedefte çalışmıyorsa kırmızı "X ile çalışmaz".
 * Aksi hâlde iki aracın durumu özetlenir:
 * - ikisi de çalışır → "Claude ✓ · Antigravity ✓"
 * - biri çalışır, öbürü kesin olarak çalışmaz → "Yalnızca Claude" / "Yalnızca Antigravity"
 * - ikisi de bilinmiyor → "uyumluluk bilinmiyor"
 * - biri bilinmiyor → "Claude ✓ · Antigravity ?" gibi işaretli özet ("bilinmiyor" asla "Yalnızca …" sayılmaz)
 * Seçili hedefte durum bilinmiyorsa rozet soluk, çalışıyorsa mavidir.
 */
export function uyumRozeti(s: Skill, hedef: Hedef, t: Metinler): RozetBilgisi {
  const u = uyum(s, hedef);
  const ad = t.hedefAdlari[hedef];
  if (u.durum === "calismaz") {
    return { metin: t.uyum.calismaz(ad), renk: "kirmizi", title: u.neden ? t.uyum.calismazNedenli(ad, u.neden) : undefined };
  }
  const c = s.uyumluluk.claude.durum;
  const a = s.uyumluluk.antigravity.durum;
  const renk = u.durum === "bilinmiyor" ? "soluk" : "mavi";
  const denedi = u.sahibiDenedi ? t.uyum.sahibiDenedi : undefined;
  if (c === "bilinmiyor" && a === "bilinmiyor") return { metin: t.uyum.bilinmiyor, renk: "soluk" };
  if (c === "calisir" && a === "calisir") return { metin: t.uyum.ikisiDe, renk, title: denedi };
  if (c === "calisir" && a === "calismaz") return { metin: t.uyum.yalnizClaude, renk, title: denedi };
  if (a === "calisir" && c === "calismaz") return { metin: t.uyum.yalnizAntigravity, renk, title: denedi };
  const title = [t.uyum.isaretAciklama, denedi].filter(Boolean).join(" · ");
  return { metin: t.uyum.ozet(t.uyum.isaret[c], t.uyum.isaret[a]), renk, title };
}

/** "Yalnız uyumluları göster" açıkken seçili hedefte çalışmayan skill'ler atılır. */
export function uyumluSuz(skills: Skill[], hedef: Hedef, yalnizUyumlu: boolean): Skill[] {
  return yalnizUyumlu ? skills.filter((s) => uyum(s, hedef).durum !== "calismaz") : skills;
}
