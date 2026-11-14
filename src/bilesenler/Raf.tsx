import { useId } from "react";
import { useMetinler } from "../i18n";
import type { Skill } from "../katalog/sema";
import { SkillKarti } from "./SkillKarti";

/** Kart ızgarası (Keşfet rafları, arama sonuçları ve Kategori ekranı ortak kullanır). */
export function Izgara({ skills }: { skills: Skill[] }) {
  return (
    <div className="izgara">
      {skills.map((s) => (
        <SkillKarti key={s.id} skill={s} />
      ))}
    </div>
  );
}

type Props = {
  baslik: string;
  skills: Skill[];
  /** Verilirse başlığın yanında "Tümünü gör →" bağlantısı çıkar. */
  onTumunuGor?(): void;
};

/** Keşfet'teki tek raf: başlık, isteğe bağlı "Tümünü gör →" ve kartlar. */
export function Raf({ baslik, skills, onTumunuGor }: Props) {
  const tr = useMetinler();
  const id = useId();
  return (
    <section className="raf" aria-labelledby={id}>
      <div className="raf-ust">
        <h3 id={id}>{baslik}</h3>
        {onTumunuGor && (
          <button type="button" className="raf-tumu" onClick={onTumunuGor}>
            {tr.kesfet.tumunuGor}
          </button>
        )}
      </div>
      <Izgara skills={skills} />
    </section>
  );
}
