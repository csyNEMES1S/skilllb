import { useCallback, useEffect, useRef, useState } from "react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { api, hataya } from "../api/tauri";
import { IstemSatiri } from "../bilesenler/IstemSatiri";
import { hataMetni, useDil, useMetinler } from "../i18n";
import { yerelSkill } from "../lib/skillMetni";
import type { Skill } from "../katalog/sema";
import { ikinciTik } from "../lib/tik";
import { useDepo } from "../state/depo";

type ZipDurumu = { tur: "hazirlaniyor" } | { tur: "hazir"; yol: string } | { tur: "hata"; metin: string };


function dosyaAdi(yol: string): string {
  return yol.split(/[\\/]/).pop() || yol;
}

function Rehber({ skill }: { skill: Skill }) {
  const tr = useMetinler();
  const kayit = useDepo((d) => d.kayitlar.find((k) => k.skill_id === skill.id && k.hedef === "claude-sohbet"));
  const gecmisVar = useDepo((d) => d.gecmis.length > 0);
  const { bildir, geri, kayitEkle } = useDepo.getState();
  const [zip, setZip] = useState<ZipDurumu>({ tur: "hazirlaniyor" });
  const [onaylaniyor, setOnaylaniyor] = useState(false);
  // StrictMode efekti iki kez çalıştırır; zip yalnız bir kez hazırlansın.
  const basladi = useRef(false);

  const hazirla = useCallback(async () => {
    setZip({ tur: "hazirlaniyor" });
    try {
      setZip({ tur: "hazir", yol: await api.rehberZip(skill) });
    } catch (e) {
      setZip({ tur: "hata", metin: hataMetni(hataya(e), tr) });
    }
  }, [skill]);

  useEffect(() => {
    if (basladi.current) return;
    basladi.current = true;
    void hazirla();
  }, [hazirla]);

  async function klasoruAc(yol: string) {
    try {
      await api.klasordeGoster(yol);
    } catch (e) {
      bildir({ tur: "hata", metin: hataMetni(hataya(e), tr, { IzinsizYol: tr.hatalar.klasorAcilamiyor }) });
    }
  }

  async function onayla() {
    if (onaylaniyor) return;
    setOnaylaniyor(true);
    try {
      kayitEkle(await api.rehberliOnayla(skill.id, skill.kaynak.sha));
      bildir({ tur: "basari", metin: tr.rehber.onaylandi(skill.ad) });
      geri();
    } catch (e) {
      bildir({ tur: "hata", metin: hataMetni(hataya(e), tr) });
      setOnaylaniyor(false);
    }
  }

  const guncelleme = kayit?.durum === "rehberli" && kayit.sha !== skill.kaynak.sha;

  return (
    <div className="rehber">
      {gecmisVar && (
        <div>
          <button type="button" className="btn ghost" onClick={geri}>
            {tr.ustCubuk.geri}
          </button>
        </div>
      )}
      <h1>{tr.rehber.baslik(skill.ad)}</h1>
      {guncelleme && <p className="not">{tr.rehber.guncelleAciklama}</p>}

      {zip.tur === "hazirlaniyor" && (
        <div className="satir" role="status">
          <div className="satir-ikon bos" aria-hidden="true">
            …
          </div>
          <div className="satir-metin">
            <b>{tr.rehber.hazirlaniyor}</b>
          </div>
        </div>
      )}
      {zip.tur === "hazir" && (
        <div className="satir basarili">
          <div className="satir-ikon k-veri-grafik" aria-hidden="true">
            ✓
          </div>
          <div className="satir-metin">
            <b>{tr.rehber.zipHazir(dosyaAdi(zip.yol))}</b>
            <small className="rehber-yol">
              {tr.rehber.zipYeri} <code title={zip.yol}>{zip.yol}</code>
            </small>
          </div>
          <button type="button" className="btn ghost" onClick={() => void klasoruAc(zip.yol)}>
            {tr.rehber.klasoruAc}
          </button>
        </div>
      )}
      {zip.tur === "hata" && (
        <div className="satir hatali" role="alert">
          <div className="satir-ikon bos" aria-hidden="true">
            !
          </div>
          <div className="satir-metin">
            <b>{tr.rehber.zipHatasi}</b>
            <span className="satir-aciklama">{zip.metin}</span>
          </div>
          <button type="button" className="btn ghost" onClick={() => void hazirla()}>
            {tr.dugmeler.tekrarDene}
          </button>
        </div>
      )}

      {[tr.rehber.adim1, tr.rehber.adim2, tr.rehber.adim3].map((adim, i) => (
        <section key={adim} className="kutu">
          <h3>
            {i + 1}. {adim}
          </h3>
          <img className="rehber-gorsel" src={`/rehber/adim-${i + 1}.svg`} alt={tr.rehber.adimGorseli(i + 1)} />
          {i === 2 && skill.ornekCumleler[0] && <IstemSatiri metin={skill.ornekCumleler[0]} />}
        </section>
      ))}

      <div className="rehber-eylemler">
        <button type="button" className="btn ghost" onClick={() => openUrl("claude://").catch(() => undefined)}>
          {tr.rehber.desktopuAc}
        </button>
        <button
          type="button"
          className={`btn kur${onaylaniyor ? " mesgul" : ""}`}
          disabled={zip.tur !== "hazir" || onaylaniyor}
          onClick={(e) => !ikinciTik(e) && void onayla()}
        >
          {tr.rehber.yukledim}
        </button>
      </div>
    </div>
  );
}

/** Claude Desktop sohbet tarafı için kurulum rehberi (taslak "4 · Desktop kurulum rehberi"). */
export function DesktopRehberi({ id }: { id: string }) {
  const tr = useMetinler();
  const dil = useDil();
  const skill = useDepo((d) => d.katalog?.skills.find((s) => s.id === id));
  const katalog = useDepo((d) => d.katalog);
  const geri = useDepo((d) => d.geri);
  if (!katalog) return <p className="yer-tutucu">{tr.katalog.yukleniyor}</p>;
  if (!skill) {
    return (
      <div className="yer-tutucu">
        <p>{tr.skill.bulunamadi}</p>
        <button type="button" className="btn ghost" style={{ marginTop: 12 }} onClick={geri}>
          {tr.ustCubuk.geri}
        </button>
      </div>
    );
  }
  return <Rehber skill={yerelSkill(skill, dil)} />;
}
