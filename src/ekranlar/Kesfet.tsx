import { useMemo, useState } from "react";
import { KurDugmesi } from "../bilesenler/KurDugmesi";
import { Izgara, Raf } from "../bilesenler/Raf";
import { useDil, useMetinler } from "../i18n";
import { yerelSkill } from "../lib/skillMetni";
import type { Katalog, KategoriId, Skill } from "../katalog/sema";
import { ara } from "../lib/arama";
import { doluKategoriler, raflariOlustur } from "../lib/raflar";
import { uyumluSuz } from "../lib/uyum";
import { useDepo } from "../state/depo";

/** "Yalnız uyumluları göster" anahtarı; açıkken gizlenen skill sayısını da söyler. */
export function UyumluAnahtari({ gizlenen }: { gizlenen: number }) {
  const tr = useMetinler();
  const acik = useDepo((d) => d.yalnizUyumlu);
  const hedef = useDepo((d) => d.hedef);
  const uyumluAyarla = useDepo((d) => d.uyumluAyarla);
  return (
    <div className="anahtar-satir">
      {acik && gizlenen > 0 && <span className="meta">{tr.kesfet.uyumluGizlendi(gizlenen, tr.hedefAdlari[hedef])}</span>}
      <label className="anahtar">
        <input type="checkbox" role="switch" checked={acik} onChange={(e) => uyumluAyarla(e.currentTarget.checked)} />
        <span className="anahtar-iz" aria-hidden="true" />
        <span>{tr.kesfet.yalnizUyumlular}</span>
      </label>
    </div>
  );
}

/** Kategori çipleri: "Tümü" + yalnız skill'i olan kategoriler. `secili` null ise "Tümü" seçilidir. */
export function KategoriCipleri({
  katalog,
  secili,
  onSec,
  tumu = true,
}: {
  katalog: Katalog;
  secili: KategoriId | null;
  onSec(id: KategoriId | null): void;
  tumu?: boolean;
}) {
  const tr = useMetinler();
  const cip = (on: boolean) => `cip${on ? " on" : ""}`;
  return (
    <div className="cipler" role="group" aria-label={tr.kesfet.kategoriler}>
      {tumu && (
        <button type="button" className={cip(secili === null)} aria-pressed={secili === null} onClick={() => onSec(null)}>
          {tr.kesfet.tumu}
        </button>
      )}
      {doluKategoriler(katalog).map((k) => (
        <button key={k.id} type="button" className={cip(secili === k.id)} aria-pressed={secili === k.id} onClick={() => onSec(k.id)}>
          {tr.kategoriAdlari[k.id]}
        </button>
      ))}
    </div>
  );
}

function HaftaninSkilli({ skill: ham }: { skill: Skill }) {
  const tr = useMetinler();
  const skill = yerelSkill(ham, useDil());
  const git = useDepo((d) => d.git);
  return (
    <section className="vitrin" aria-label={tr.kesfet.haftaninSkilli}>
      <div className="vitrin-metin">
        <span className="etiket">{tr.kesfet.haftaninSkilli}</span>
        <h2>{skill.ad}</h2>
        <p>{tr.kesfet.haftaninMeta(skill.kisaAciklama, tr.kart.yildiz(skill.yildiz), skill.yazar)}</p>
      </div>
      <div className="vitrin-eylemler">
        <button type="button" className="btn ghost" onClick={() => git({ ad: "skill", id: skill.id })}>
          {tr.kesfet.detay}
        </button>
        <KurDugmesi skill={skill} />
      </div>
    </section>
  );
}

/** Keşfet (vitrin): haftanın skill'i, kategori çipleri ve raflar. Arama doluyken yalnız sonuç ızgarası görünür. */
export function Kesfet() {
  const tr = useMetinler();
  const katalog = useDepo((d) => d.katalog);
  const hedef = useDepo((d) => d.hedef);
  const yalnizUyumlu = useDepo((d) => d.yalnizUyumlu);
  const arama = useDepo((d) => d.arama);
  const git = useDepo((d) => d.git);
  const [kategori, setKategori] = useState<KategoriId | null>(null);

  const q = arama.trim();
  const gorunum = useMemo(() => {
    if (!katalog) return null;
    if (q) {
      const bulunan = ara(katalog.skills, q);
      const sonuc = uyumluSuz(bulunan, hedef, yalnizUyumlu);
      return { tur: "arama" as const, sonuc, gizlenen: bulunan.length - sonuc.length };
    }
    const kapsam = kategori ? katalog.skills.filter((s) => s.kategori === kategori) : katalog.skills;
    const suzulmus = uyumluSuz(kapsam, hedef, yalnizUyumlu);
    const { raflar } = raflariOlustur({ ...katalog, skills: suzulmus }, tr);
    return {
      tur: "raflar" as const,
      haftanin: katalog.skills.find((s) => s.haftaninSkilli),
      raflar,
      gizlenen: kapsam.length - suzulmus.length,
    };
  }, [katalog, q, kategori, hedef, yalnizUyumlu]);

  if (!katalog || !gorunum) return <p className="yer-tutucu">{tr.katalog.yukleniyor}</p>;
  if (katalog.skills.length === 0) return <p className="yer-tutucu">{tr.kesfet.katalogBos}</p>;

  if (gorunum.tur === "arama") {
    return (
      <>
        <div className="satir-ust">
          <h2 className="sonuc-baslik" aria-live="polite">
            {gorunum.sonuc.length > 0 ? tr.kesfet.aramaSonucu(gorunum.sonuc.length, q) : tr.kesfet.aramaBos(q)}
          </h2>
          <UyumluAnahtari gizlenen={gorunum.gizlenen} />
        </div>
        {gorunum.sonuc.length > 0 && <Izgara skills={gorunum.sonuc} />}
      </>
    );
  }

  return (
    <>
      {gorunum.haftanin && <HaftaninSkilli skill={gorunum.haftanin} />}
      <div className="satir-ust">
        <KategoriCipleri katalog={katalog} secili={kategori} onSec={setKategori} />
        <UyumluAnahtari gizlenen={gorunum.gizlenen} />
      </div>
      {gorunum.raflar.length === 0 && <p className="yer-tutucu">{tr.kesfet.filtreBos}</p>}
      {gorunum.raflar.map((r) => (
        <Raf
          key={r.kategori ?? "one-cikan"}
          baslik={r.baslik}
          skills={r.skills}
          onTumunuGor={r.kategori ? () => git({ ad: "kategori", id: r.kategori! }) : undefined}
        />
      ))}
    </>
  );
}
