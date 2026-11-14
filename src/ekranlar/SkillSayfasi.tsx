import { useId, useState } from "react";
import { openUrl } from "@tauri-apps/plugin-opener";
import type { Hedef } from "../api/tauri";
import { IstemSatiri } from "../bilesenler/IstemSatiri";
import { KurDugmesi } from "../bilesenler/KurDugmesi";
import { Markdown } from "../bilesenler/Markdown";
import { OrnekKarti } from "../bilesenler/OrnekKarti";
import { SkillGorseli } from "../bilesenler/SkillGorseli";
import { UyumRozeti } from "../bilesenler/UyumRozeti";
import { useDil, useMetinler, type Metinler } from "../i18n";
import { ornekCumlelerCevrili, yerelSkill } from "../lib/skillMetni";
import { KATEGORILER, type Skill } from "../katalog/sema";
import { kullanimAdimlari } from "../lib/uyum";
import { goreliZaman, kisaTarih } from "../lib/zaman";
import { useDepo } from "../state/depo";

type Sekme = "genel" | "nasil" | "ornekler" | "github";
const SEKMELER: Sekme[] = ["genel", "nasil", "ornekler", "github"];

type Agac = Map<string, Agac | null>;

/** `dosyalar` listesinden "├─ / └─" biçiminde klasör ağacı metni üretir (kök: skill klasörünün adı). */
export function dosyaAgaci(kok: string, dosyalar: { yol: string }[]): string {
  const agac: Agac = new Map();
  for (const { yol } of dosyalar) {
    const parcalar = yol.split("/");
    let d = agac;
    parcalar.forEach((p, i) => {
      if (i === parcalar.length - 1) {
        if (!d.has(p)) d.set(p, null);
        return;
      }
      let alt = d.get(p);
      if (!alt) {
        alt = new Map();
        d.set(p, alt);
      }
      d = alt;
    });
  }
  const satirlar = [`${kok}/`];
  const yaz = (d: Agac, onek: string) => {
    const girdiler = Array.from(d.entries());
    girdiler.forEach(([ad, alt], i) => {
      const son = i === girdiler.length - 1;
      satirlar.push(`${onek}${son ? "└─ " : "├─ "}${ad}${alt ? "/" : ""}`);
      if (alt) yaz(alt, onek + (son ? "   " : "│  "));
    });
  };
  yaz(agac, "");
  return satirlar.join("\n");
}

function lisansMetni(s: Skill, tr: Metinler): string {
  if (s.lisans.durum === "kisitli") return tr.skill.lisansKisitli;
  if (s.lisans.durum === "yok" || !s.lisans.spdx) return tr.skill.lisansYok;
  return s.lisans.spdx;
}

function guvenlikMetni(s: Skill, tr: Metinler): string {
  const n = s.guvenlik.betikler.length;
  if (n === 0) return tr.skill.betikYok;
  return `${tr.skill.betikVar(n)} ${s.guvenlik.agIpucu ? tr.skill.agVar : tr.skill.agYok}`;
}

const tarayicidaAc = (adres: string) => openUrl(adres).catch(() => undefined);

function GenelBakis({ skill }: { skill: Skill }) {
  const tr = useMetinler();
  const { kapak, onceSonra } = skill.gorseller;
  return (
    <>
      {onceSonra.length > 0 ? (
        <div className="medya" role="img" aria-label={tr.skill.onceSonra}>
          {onceSonra.slice(0, 2).map((src, i) => (
            <span key={src} className="medya-parca">
              {i > 0 && (
                <span className="medya-ok" aria-hidden="true">
                  →
                </span>
              )}
              <img src={src} alt="" loading="lazy" decoding="async" />
            </span>
          ))}
        </div>
      ) : (
        kapak && (
          <div className="medya">
            <img src={kapak} alt="" loading="lazy" decoding="async" />
          </div>
        )
      )}
      {skill.neIseYarar.length > 0 && (
        <section className="kutu">
          <h3>{tr.skill.neIseYarar}</h3>
          <ul className="madde">
            {skill.neIseYarar.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        </section>
      )}
      {skill.ornekCumleler[0] && (
        <section className="kutu">
          <h3>{tr.skill.hemenDene}</h3>
          <IstemSatiri metin={skill.ornekCumleler[0]} />
        </section>
      )}
    </>
  );
}

function NasilKullanilir({ skill }: { skill: Skill }) {
  const tr = useMetinler();
  const dil = useDil();
  const hedef = useDepo((d) => d.hedef);
  const adimlar = kullanimAdimlari(skill, hedef, tr);
  return (
    <section className="kutu">
      <h3>{tr.skill.nasilKullanilir}</h3>
      <ol className="adimlar">
        {adimlar.map((a, i) => (
          <li key={i}>
            {i + 1}. {a}
          </li>
        ))}
      </ol>
      {skill.ornekCumleler.length > 0 && (
        <>
          <span className="meta">{tr.skill.ornekCumleler}</span>
          {!ornekCumlelerCevrili(skill, dil) && <span className="meta dil-notu">{tr.skill.ornekCumlelerDilNotu}</span>}
          {skill.ornekCumleler.map((c) => (
            <IstemSatiri key={c} metin={c} />
          ))}
        </>
      )}
    </section>
  );
}

function Ornekler({ skill }: { skill: Skill }) {
  const tr = useMetinler();
  return (
    <section className="kutu">
      <h3>
        {tr.skill.ornekler} <span className="kutu-alt">{tr.skill.orneklerAlt}</span>
      </h3>
      {skill.ornekler.length === 0 ? (
        <div className="bos-durum">
          <b>{tr.skill.orneklerBos}</b>
          <span className="meta">{tr.skill.orneklerBosAlt}</span>
        </div>
      ) : (
        <div className="galeri">
          {skill.ornekler.map((o) => (
            <OrnekKarti key={o.url} ornek={o} />
          ))}
        </div>
      )}
    </section>
  );
}

function GitHub({ skill }: { skill: Skill }) {
  const tr = useMetinler();
  const kok = skill.kaynak.yol.split("/").pop() ?? skill.id;
  return (
    <>
      <div className="repo">
        <span className="repo-ad">
          {skill.kaynak.repo} › <b>{kok}</b> · {tr.kart.yildiz(skill.yildiz)}
        </span>
        <button type="button" className="btn ghost" onClick={() => tarayicidaAc(skill.kaynak.url)}>
          {tr.skill.githubdaAc}
        </button>
      </div>
      <section className="kutu">
        <h3>
          {tr.skill.dosyalar} <span className="kutu-alt">{tr.skill.dosyaSayisi(skill.dosyalar.length)}</span>
        </h3>
        <pre className="dosyalar">{dosyaAgaci(kok, skill.dosyalar)}</pre>
      </section>
      <section className="kutu">
        {skill.readme.trim() ? <Markdown metin={skill.readme} kaynak={skill.kaynak} /> : <p className="meta">{tr.skill.readmeBos}</p>}
      </section>
    </>
  );
}

function Bilgiler({ skill, hedef }: { skill: Skill; hedef: Hedef }) {
  const tr = useMetinler();
  const kb = Math.max(1, Math.round(skill.boyut / 1024));
  return (
    <section className="kutu">
      <h3>{tr.skill.bilgiler}</h3>
      <dl className="kv">
        <div>
          <dt>{tr.skill.surum}</dt>
          <dd>{skill.surum}</dd>
        </div>
        <div>
          <dt>{tr.skill.guncelleme}</dt>
          <dd title={kisaTarih(skill.guncellemeTarihi)}>{goreliZaman(skill.guncellemeTarihi)}</dd>
        </div>
        <div>
          <dt>{tr.skill.boyut}</dt>
          <dd>{tr.skill.boyutKb(kb)}</dd>
        </div>
        <div>
          <dt>{tr.skill.lisans}</dt>
          <dd>{lisansMetni(skill, tr)}</dd>
        </div>
        <div>
          <dt>{tr.skill.calisir}</dt>
          <dd>
            <UyumRozeti skill={skill} hedef={hedef} />
          </dd>
        </div>
        <div>
          <dt>{tr.skill.yazar}</dt>
          <dd>{skill.yazar}</dd>
        </div>
        <div>
          <dt>{tr.skill.kaynak}</dt>
          <dd>
            <button type="button" className="baglanti" onClick={() => tarayicidaAc(skill.kaynak.url)}>
              {tr.skill.kaynakLink}
            </button>
          </dd>
        </div>
      </dl>
    </section>
  );
}

/** Skill sayfası (taslak "3 · Skill sayfası"): başlık + Kur, dört sekme, sağda Bilgiler / Güvenlik / Benzerler. */
export function SkillSayfasi({ id }: { id: string }) {
  const tr = useMetinler();
  const dil = useDil();
  const katalog = useDepo((d) => d.katalog);
  const hedef = useDepo((d) => d.hedef);
  const gecmisVar = useDepo((d) => d.gecmis.length > 0);
  const { git, geri } = useDepo.getState();
  const [sekme, setSekme] = useState<Sekme>("genel");
  const kimlik = useId();

  if (!katalog) return <p className="yer-tutucu">{tr.katalog.yukleniyor}</p>;
  const bulunan = katalog.skills.find((s) => s.id === id);
  if (!bulunan) {
    return (
      <div className="yer-tutucu">
        <p>{tr.skill.bulunamadi}</p>
        {gecmisVar && (
          <button type="button" className="btn ghost" style={{ marginTop: 12 }} onClick={geri}>
            {tr.ustCubuk.geri}
          </button>
        )}
      </div>
    );
  }

  const skill = yerelSkill(bulunan, dil);
  const kategoriAdi = tr.kategoriAdlari[skill.kategori] ?? KATEGORILER.find((k) => k.id === skill.kategori)?.ad ?? skill.kategori;
  const benzerler = skill.benzerler
    .map((b) => katalog.skills.find((s) => s.id === b))
    .filter((s): s is Skill => !!s && s.id !== skill.id)
    .map((s) => yerelSkill(s, dil));
  const etiket: Record<Sekme, string> = {
    genel: tr.skill.sekmeler.genel,
    nasil: tr.skill.sekmeler.nasil,
    ornekler: tr.skill.sekmeler.ornekler(skill.ornekler.length),
    github: tr.skill.sekmeler.github,
  };
  const metaParcalari = [skill.yazar, tr.skill.surumKisa(skill.surum), tr.kart.yildiz(skill.yildiz), kategoriAdi];
  if (skill.lisans.durum === "acik" && skill.lisans.spdx) metaParcalari.push(skill.lisans.spdx);

  function sekmeTusu(e: React.KeyboardEvent) {
    const i = SEKMELER.indexOf(sekme);
    const yeni = e.key === "ArrowRight" ? SEKMELER[(i + 1) % 4] : e.key === "ArrowLeft" ? SEKMELER[(i + 3) % 4] : null;
    if (!yeni) return;
    e.preventDefault();
    setSekme(yeni);
    document.getElementById(`${kimlik}-${yeni}`)?.focus();
  }

  return (
    <div className="skill-sayfasi">
      {gecmisVar && (
        <div>
          <button type="button" className="btn ghost" onClick={geri}>
            {tr.ustCubuk.geri}
          </button>
        </div>
      )}
      <header className="skill-bas">
        <SkillGorseli skill={skill} boyut={84} className="skill-ikon" />
        <div className="skill-bas-metin">
          <h1>
            {skill.ad} {skill.dogrulandi && <span className="rozet yesil">{tr.kart.dogrulandi}</span>}
          </h1>
          <p>{skill.kisaAciklama}</p>
          <span className="meta">{metaParcalari.join(" · ")}</span>
        </div>
        <div className="skill-bas-kur">
          <KurDugmesi skill={skill} buyuk />
          <span className="meta">{tr.hedefeKurulacak[hedef]}</span>
        </div>
      </header>

      <div className="sekmeler" role="tablist" aria-label={tr.skill.sekmelerEtiketi} onKeyDown={sekmeTusu}>
        {SEKMELER.map((s) => (
          <button
            key={s}
            id={`${kimlik}-${s}`}
            type="button"
            role="tab"
            className={`sekme${sekme === s ? " on" : ""}`}
            aria-selected={sekme === s}
            aria-controls={`${kimlik}-panel`}
            tabIndex={sekme === s ? 0 : -1}
            onClick={() => setSekme(s)}
          >
            {etiket[s]}
          </button>
        ))}
      </div>

      <div className="skill-izgara">
        <div className="skill-ana" id={`${kimlik}-panel`} role="tabpanel" aria-labelledby={`${kimlik}-${sekme}`}>
          {sekme === "genel" && <GenelBakis skill={skill} />}
          {sekme === "nasil" && <NasilKullanilir skill={skill} />}
          {sekme === "ornekler" && <Ornekler skill={skill} />}
          {sekme === "github" && <GitHub skill={skill} />}
        </div>
        <aside className="skill-yan">
          <Bilgiler skill={skill} hedef={hedef} />
          <section className="kutu">
            <h3>{tr.skill.guvenlik}</h3>
            <p className="guvenlik-metni">{guvenlikMetni(skill, tr)}</p>
            <button type="button" className="btn ghost" onClick={() => setSekme("github")}>
              {tr.skill.dosyalariGor}
            </button>
          </section>
          {benzerler.length > 0 && (
            <section className="kutu">
              <h3>{tr.skill.benzerler}</h3>
              <div className="benzerler">
                {benzerler.map((b) => (
                  <button key={b.id} type="button" className="benzer" onClick={() => git({ ad: "skill", id: b.id })}>
                    <SkillGorseli skill={b} boyut={28} />
                    <span>{b.ad}</span>
                  </button>
                ))}
              </div>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
