import { useState } from "react";
import { api, hataya } from "../api/tauri";
import { OnayKutusu } from "../bilesenler/OnayKutusu";
import { SkillGorseli } from "../bilesenler/SkillGorseli";
import { UyumRozeti } from "../bilesenler/UyumRozeti";
import { hataMetni, useDil, useMetinler } from "../i18n";
import { yerelSkill } from "../lib/skillMetni";
import type { Skill } from "../katalog/sema";
import { listeEsle, type Liste } from "../lib/paylasim";
import { ikinciTik } from "../lib/tik";
import { uyum } from "../lib/uyum";
import { hedefBulundu, TEK_TIK_HEDEFLER, useDepo } from "../state/depo";

/** Satırın altındaki durum metni (kurulum sonrası ya da neden atlandığı). */
type Sonuc = { tur: "kuruldu" | "atlandi"; metin: string };

/**
 * Paylaşılan liste ekranı: listedeki skill'ler uyumluluk rozetli satırlar olarak, katalogda olmayanlar
 * "Bu skill katalogda yok" olarak gösterilir. Kurulum yalnız "Hepsini kur" ve onayla başlar; bağlantının
 * açılması tek başına hiçbir şey kurmaz. Hedef sohbet tarafıysa her skill için rehber sunulur.
 */
export function PaylasilanListe({ liste }: { liste: Liste }) {
  const tr = useMetinler();
  const katalog = useDepo((d) => d.katalog);
  const hedef = useDepo((d) => d.hedef);
  const kayitlar = useDepo((d) => d.kayitlar);
  const araclar = useDepo((d) => d.araclar);
  const { git, bildir, kayitEkle } = useDepo.getState();

  const [sonuclar, setSonuclar] = useState<Record<string, Sonuc>>({});
  const [ilerleme, setIlerleme] = useState<{ i: number; n: number } | null>(null);
  const [ozet, setOzet] = useState<string | null>(null);
  const [onay, setOnay] = useState(false);

  const dil = useDil();
  const eslesme = katalog ? listeEsle(liste, katalog) : { bulunan: [], bilinmeyen: liste.idler };
  const bulunan = eslesme.bulunan.map((s) => yerelSkill(s, dil));
  const { bilinmeyen } = eslesme;
  const hedefAdi = tr.hedefAdlari[hedef];
  const sohbet = hedef === "claude-sohbet";
  const hedefVar = TEK_TIK_HEDEFLER.includes(hedef) && hedefBulundu(araclar, hedef);

  const kuruluMu = (s: Skill) => kayitlar.some((k) => k.skill_id === s.id && k.hedef === hedef);
  const calismazMi = (s: Skill) => uyum(s, hedef).durum === "calismaz";
  const kurulacaklar = bulunan.filter((s) => !kuruluMu(s) && !calismazMi(s));
  const bilinmeyenUyum = kurulacaklar.filter((s) => uyum(s, hedef).durum === "bilinmiyor").length;

  async function hepsiniKur() {
    const yeni: Record<string, Sonuc> = {};
    let kurulan = 0;
    let atlanan = bilinmeyen.length;
    const sirada = bulunan;
    for (const s of sirada) {
      if (kuruluMu(s)) {
        yeni[s.id] = { tur: "atlandi", metin: tr.paylasim.zatenKurulu };
        atlanan++;
      } else if (calismazMi(s)) {
        yeni[s.id] = { tur: "atlandi", metin: tr.paylasim.calismazAtlandi(hedefAdi) };
        atlanan++;
      }
    }
    setSonuclar({ ...yeni });
    const liste = sirada.filter((s) => !yeni[s.id]);
    for (let i = 0; i < liste.length; i++) {
      const s = liste[i];
      setIlerleme({ i: i + 1, n: liste.length });
      try {
        kayitEkle(await api.skillKur(hedef, s, false));
        yeni[s.id] = { tur: "kuruldu", metin: tr.paylasim.kuruldu };
        kurulan++;
      } catch (e) {
        const h = hataya(e);
        // Dolu klasörün üzerine toplu kurulumda yazılmaz; kullanıcı skill sayfasından tek tek onaylayabilir.
        yeni[s.id] = {
          tur: "atlandi",
          metin: h.tur === "HedefDolu" ? tr.paylasim.klasorDoluAtlandi : tr.paylasim.hataAtlandi(hataMetni(h, tr)),
        };
        atlanan++;
      }
      setSonuclar({ ...yeni });
    }
    setIlerleme(null);
    const metin = tr.paylasim.ozet(kurulan, atlanan);
    setOzet(metin);
    bildir({ tur: kurulan > 0 || atlanan === 0 ? "basari" : "hata", metin });
  }

  function satirDurumu(s: Skill): string {
    const r = sonuclar[s.id];
    if (r) return r.metin;
    if (sohbet) return s.kisaAciklama;
    if (kuruluMu(s)) return tr.paylasim.zatenKurulu;
    if (calismazMi(s)) return tr.paylasim.calismazAtlandi(hedefAdi);
    return s.kisaAciklama;
  }

  const kuruyor = ilerleme !== null;

  return (
    <div className="kurulu paylasilan">
      <div className="kurulu-ust">
        <div>
          <h1>{liste.ad || tr.paylasim.varsayilanAd}</h1>
          <p className="meta">{tr.paylasim.ekranAlt(liste.idler.length)}</p>
        </div>
        <div className="kurulu-ust-eylemler">
          {sohbet ? null : hedefVar ? (
            <button
              type="button"
              className={`btn kur big${kuruyor ? " mesgul" : ""}`}
              disabled={kuruyor || kurulacaklar.length === 0}
              title={kurulacaklar.length === 0 ? tr.paylasim.kurulacakYok : undefined}
              onClick={(e) => !ikinciTik(e) && setOnay(true)}
            >
              {kuruyor ? tr.paylasim.kuruluyor(ilerleme.i, ilerleme.n) : tr.paylasim.hepsiniKur(kurulacaklar.length)}
            </button>
          ) : (
            <button type="button" className="btn ghost" title={tr.kurulum.hedefBulunamadi(hedefAdi)} onClick={() => git({ ad: "arac-secimi" })}>
              {tr.dugmeler.aracSec}
            </button>
          )}
        </div>
      </div>
      {sohbet && <p className="not">{tr.paylasim.sohbetNotu}</p>}
      {ozet && (
        <p className="not" role="status">
          {ozet}
        </p>
      )}

      <div className="liste">
        {bulunan.map((s) => {
          const r = sonuclar[s.id];
          return (
            <div key={s.id} className={`satir${calismazMi(s) ? " soluk" : ""}`}>
              <SkillGorseli skill={s} boyut={40} className="satir-ikon" />
              <div className="satir-metin">
                <span className="satir-baslik">
                  <b className="satir-ad">{s.ad}</b>
                  <UyumRozeti skill={s} hedef={hedef} />
                  {r && <span className={`rozet ${r.tur === "kuruldu" ? "yesil" : "soluk"}`}>{r.tur === "kuruldu" ? tr.paylasim.kuruldu : "—"}</span>}
                </span>
                <small className="satir-durum" title={satirDurumu(s)}>
                  {satirDurumu(s)}
                </small>
              </div>
              <div className="satir-eylemler">
                {sohbet ? (
                  <button type="button" className="btn ghost" onClick={() => git({ ad: "rehber", id: s.id })}>
                    {tr.paylasim.rehber}
                  </button>
                ) : (
                  <button type="button" className="btn ghost" onClick={() => git({ ad: "skill", id: s.id })}>
                    {tr.kesfet.detay}
                  </button>
                )}
              </div>
            </div>
          );
        })}
        {bilinmeyen.map((id) => (
          <div key={id} className="satir soluk">
            <div className="satir-ikon bos" aria-hidden="true">
              ?
            </div>
            <div className="satir-metin">
              <span className="satir-baslik">
                <b className="satir-ad">{id}</b>
              </span>
              <small className="satir-durum">{tr.paylasim.katalogdaYok}</small>
            </div>
          </div>
        ))}
      </div>

      {onay && (
        <OnayKutusu
          baslik={tr.paylasim.onayBaslik}
          metin={tr.paylasim.onayMetni(kurulacaklar.length, hedefAdi, bilinmeyenUyum)}
          evet={tr.paylasim.hepsiniKur(kurulacaklar.length)}
          onEvet={() => {
            setOnay(false);
            void hepsiniKur();
          }}
          onHayir={() => setOnay(false)}
        />
      )}
    </div>
  );
}
