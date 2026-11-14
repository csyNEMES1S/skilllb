import type { Hedef } from "../api/tauri";
import { useMetinler } from "../i18n";
import type { Skill } from "../katalog/sema";
import { uyumRozeti } from "../lib/uyum";

/** Seçili hedefe göre uyumluluk rozeti; metin ve renk kuralları `uyumRozeti` içindedir (tasarım §5.5). */
export function UyumRozeti({ skill, hedef }: { skill: Skill; hedef: Hedef }) {
  const tr = useMetinler();
  const r = uyumRozeti(skill, hedef, tr);
  return (
    <span className={`rozet ${r.renk}`} title={r.title}>
      {r.metin}
    </span>
  );
}
