import { useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { openUrl } from "@tauri-apps/plugin-opener";
import { api, hataya, type AracBilgisi, type Hedef } from "../api/tauri";
import logo from "../assets/logo.svg";
import { DilSecici } from "../bilesenler/DilSecici";
import { OnayKutusu } from "../bilesenler/OnayKutusu";
import { hataMetni, useMetinler } from "../i18n";
import { ilkHedef } from "./Acilis";
import { HEDEF_SIRASI, hedefBulundu, TEK_TIK_HEDEFLER, useDepo } from "../state/depo";

const INDIRME = {
  claude: "https://claude.ai/download",
  antigravity: "https://antigravity.google/download",
};

/** Satır ikonlarının renkleri (taslaktaki t1–t4 kutuları). */
const IKON_SINIFI = ["k-belge-ofis", "k-kod-test", "k-veri-grafik", "k-tasarim"];

type KlasorOnayi = { hedef: Hedef; yol: string; uyari: string };

/** "Skill'leri nereye kuralım?" ekranı: bulunan araçlar, klasör seçme, "hepsine kur" ve Devam. */
export function AracSecimi() {
  const tr = useMetinler();
  const araclar = useDepo((d) => d.araclar);
  const ayarlar = useDepo((d) => d.ayarlar);
  const kayitlar = useDepo((d) => d.kayitlar);
  const mevcutHedef = useDepo((d) => d.hedef);
  const { bildir, sifirla, yenile } = useDepo.getState();

  const [secili, setSecili] = useState<Hedef[]>(() => {
    const kayitli = ayarlar.secili_hedefler.filter((h) => hedefBulundu(araclar, h));
    return kayitli.length > 0 ? kayitli : TEK_TIK_HEDEFLER.filter((h) => hedefBulundu(araclar, h));
  });
  const [hepsine, setHepsine] = useState(ayarlar.hepsine_kur);
  const [klasorOnayi, setKlasorOnayi] = useState<KlasorOnayi | null>(null);
  const [kaydediliyor, setKaydediliyor] = useState(false);

  const bulunanSayisi = araclar.filter((a) => a.bulundu && a.hedef !== "claude-sohbet").length;
  const claudeSatirSayisi = araclar.filter((a) => a.hedef === "claude").length;

  function degistir(h: Hedef) {
    setSecili((l) => (l.includes(h) ? l.filter((x) => x !== h) : HEDEF_SIRASI.filter((x) => x === h || l.includes(x))));
  }

  async function yoluKaydet(h: Hedef, yol: string) {
    const yeni = { ...ayarlar, ozel_yollar: { ...ayarlar.ozel_yollar, [h]: yol } };
    try {
      await api.ayarlariKaydet(yeni);
      useDepo.setState({ ayarlar: yeni });
      await yenile();
      setSecili((l) => (l.includes(h) ? l : HEDEF_SIRASI.filter((x) => x === h || l.includes(x))));
    } catch (e) {
      bildir({ tur: "hata", metin: hataMetni(hataya(e), tr) });
    }
  }

  async function klasorSec(a: AracBilgisi) {
    try {
      const yol = await open({ directory: true, multiple: false, title: tr.ayarlar.klasorSecBaslik(a.ad) });
      if (typeof yol !== "string") return;
      const uyari = await api.klasorUyarisi(yol);
      if (uyari) setKlasorOnayi({ hedef: a.hedef, yol, uyari });
      else await yoluKaydet(a.hedef, yol);
    } catch (e) {
      bildir({ tur: "hata", metin: hataMetni(hataya(e), tr) });
    }
  }

  async function devam() {
    const yeni = { ...ayarlar, secili_hedefler: secili, hepsine_kur: hepsine, ilk_acilis_bitti: true };
    setKaydediliyor(true);
    try {
      await api.ayarlariKaydet(yeni);
      // Hiçbir araç seçilmediyse bulunan ilk araca düşülür (bulunamayan bir hedefe kurulmaya çalışılmasın).
      const hedef = secili.includes(mevcutHedef) ? mevcutHedef : ilkHedef(yeni, araclar);
      useDepo.setState({ ayarlar: yeni, hedef });
      sifirla({ ad: "kesfet" });
    } catch (e) {
      bildir({ tur: "hata", metin: hataMetni(hataya(e), tr) });
    } finally {
      setKaydediliyor(false);
    }
  }

  function satirAciklamasi(a: AracBilgisi): string {
    if (!a.bulundu) return tr.hosgeldin.bulunamadi;
    const n = kayitlar.filter((k) => k.hedef === a.hedef).length;
    const parcalar =
      a.hedef === "claude-sohbet" ? [tr.hosgeldin.desktopAciklama] : [a.skill_klasoru, a.not].filter((x): x is string => !!x);
    return [...parcalar, tr.hosgeldin.skillKurulu(n)].join(" · ");
  }

  return (
    <div className="hosgeldin">
      <section className="hosgeldin-pano" aria-labelledby="hosgeldin-baslik">
        <div className="hosgeldin-ust">
          <img src={logo} alt={tr.acilis.logo} />
          <div>
            <h2 id="hosgeldin-baslik">{tr.hosgeldin.baslik}</h2>
            <p className="meta">{tr.hosgeldin.bulundu(bulunanSayisi)}</p>
          </div>
          <DilSecici />
        </div>

        <div className="liste">
          {araclar.map((a, i) => {
            const tekTik = a.hedef !== "claude-sohbet";
            const sec = a.bulundu && secili.includes(a.hedef);
            // Aynı hedefin başka bir satırı bulunduysa klasör zaten belli; klasör seçme yalnız tek-tık hedeflerde.
            const klasorSecilebilir = !a.bulundu && tekTik && !hedefBulundu(araclar, a.hedef);
            return (
              <div key={`${a.ad}-${a.hedef}`} className={`satir${sec ? " secili" : ""}${a.bulundu ? "" : " soluk"}`}>
                <div className={`satir-ikon ${a.bulundu ? IKON_SINIFI[i % IKON_SINIFI.length] : "bos"}`} aria-hidden="true">
                  {a.bulundu ? a.ad.charAt(0) : "?"}
                </div>
                <div className="satir-metin">
                  <b>
                    {a.ad}
                    <span className={tekTik ? "rozet yesil" : "rozet soluk"}>{tekTik ? tr.hosgeldin.tekTik : tr.hosgeldin.rehberli}</span>
                  </b>
                  <small title={satirAciklamasi(a)}>{satirAciklamasi(a)}</small>
                </div>
                {a.bulundu ? (
                  <button type="button" className={sec ? "btn kur" : "btn ghost"} aria-pressed={sec} onClick={() => degistir(a.hedef)}>
                    {sec ? tr.hosgeldin.secildi : tr.hosgeldin.sec}
                  </button>
                ) : klasorSecilebilir ? (
                  <button type="button" className="btn ghost" onClick={() => void klasorSec(a)}>
                    {tr.hosgeldin.klasorSec}
                  </button>
                ) : null}
              </div>
            );
          })}
        </div>

        {claudeSatirSayisi > 1 && <p className="not">{tr.hosgeldin.ortakKlasorNotu}</p>}

        {bulunanSayisi === 0 && (
          <div className="hic-yok">
            <span>{tr.hosgeldin.hicBulunamadi}</span>
            <div className="baglantilar">
              <button type="button" className="btn ghost" onClick={() => void openUrl(INDIRME.claude)}>
                {tr.hosgeldin.claudeIndir}
              </button>
              <button type="button" className="btn ghost" onClick={() => void openUrl(INDIRME.antigravity)}>
                {tr.hosgeldin.antigravityIndir}
              </button>
            </div>
          </div>
        )}

        <div className="hosgeldin-alt">
          <label className="isaret">
            <input type="checkbox" checked={hepsine} onChange={(e) => setHepsine(e.currentTarget.checked)} />
            {tr.hosgeldin.hepsineKur}
          </label>
          <button type="button" className="btn kur big" disabled={kaydediliyor} onClick={() => void devam()}>
            {tr.hosgeldin.devam}
          </button>
        </div>
      </section>

      {klasorOnayi && (
        <OnayKutusu
          baslik={tr.ayarlar.klasorUyarisiBaslik}
          metin={klasorOnayi.uyari}
          evet={tr.dugmeler.devamEt}
          onEvet={() => {
            const { hedef, yol } = klasorOnayi;
            setKlasorOnayi(null);
            void yoluKaydet(hedef, yol);
          }}
          onHayir={() => setKlasorOnayi(null)}
        />
      )}
    </div>
  );
}
