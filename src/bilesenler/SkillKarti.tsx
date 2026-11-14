import { useDil, useMetinler } from "../i18n";
import { yerelSkill } from "../lib/skillMetni";
import type { Skill } from "../katalog/sema";
import { uyum } from "../lib/uyum";
import { useDepo } from "../state/depo";
import { KurDugmesi } from "./KurDugmesi";
import { SkillGorseli } from "./SkillGorseli";
import { UyumRozeti } from "./UyumRozeti";

/**
 * Vitrin kartı: görsel, ad, tek satır açıklama, meta (★ yıldız · yazar · doğrulandı · uyum) ve kurulum düğmesi.
 * Kartın herhangi bir yerine tıklamak skill sayfasını açar; klavye için görsel+ad bir düğmedir.
 * Kur düğmesinin bulunduğu alan tıklamayı karta hiç yaymaz: düğme pasifken (kurulum sürerken, "✓ Kurulu",
 * "çalışmaz") tıklama tarayıcıda karta düşüp istemeden skill sayfasını açıyordu. Seçili hedefte çalışmayan skill soluk görünür.
 */
export function SkillKarti({ skill: ham }: { skill: Skill }) {
  const tr = useMetinler();
  const skill = yerelSkill(ham, useDil());
  const hedef = useDepo((d) => d.hedef);
  const git = useDepo((d) => d.git);
  const calismaz = uyum(skill, hedef).durum === "calismaz";
  return (
    <article
      className={`kart${calismaz ? " soluk" : ""}`}
      onClick={(e) => {
        // Portal ile açılan onay kutusundaki tıklamalar da React ağacında buraya kabarır; onları yok say.
        if (e.currentTarget.contains(e.target as Node)) git({ ad: "skill", id: skill.id });
      }}
    >
      <button type="button" className="kart-ac" title={skill.kisaAciklama}>
        <SkillGorseli skill={skill} kapak />
        <span className="kart-govde">
          <span className="kart-ad">{skill.ad}</span>
          <span className="kart-aciklama">{skill.kisaAciklama}</span>
        </span>
      </button>
      <div className="kart-govde">
        <span className="kart-meta">
          <span>
            {tr.kart.yildiz(skill.yildiz)} · {skill.yazar}
          </span>
          {skill.dogrulandi && <span className="rozet yesil">{tr.kart.dogrulandi}</span>}
          <UyumRozeti skill={skill} hedef={hedef} />
        </span>
        <div className="kart-eylem" onClick={(e) => e.stopPropagation()}>
          <KurDugmesi skill={skill} />
        </div>
      </div>
    </article>
  );
}
