import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useMetinler } from "../i18n";
import type { Skill } from "../katalog/sema";
import { AD_EN_UZUN, listeBaglantisi } from "../lib/paylasim";

type Props = { skills: Skill[]; onKapat(): void };

/**
 * "Listemi paylaş" diyaloğu: kurulu katalog skill'leri onay kutularıyla (hepsi işaretli) listelenir,
 * isteğe bağlı bir ad verilir ve bağlantı panoya kopyalanır. Esc ve dışarı tıklama kapatır.
 */
export function PaylasDiyalogu({ skills, onKapat }: Props) {
  const tr = useMetinler();
  const baslikId = useId();
  const [secili, setSecili] = useState<Set<string>>(() => new Set(skills.map((s) => s.id)));
  const [ad, setAd] = useState("");
  const [kopyalandi, setKopyalandi] = useState(false);
  const [hata, setHata] = useState(false);
  const adRef = useRef<HTMLInputElement>(null);
  const kapatFn = useRef(onKapat);
  kapatFn.current = onKapat;
  const perdedeBasildi = useRef(false);

  useEffect(() => {
    const onceki = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    adRef.current?.focus();
    const tus = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        kapatFn.current();
      }
    };
    window.addEventListener("keydown", tus);
    return () => {
      window.removeEventListener("keydown", tus);
      if (onceki?.isConnected) onceki.focus();
    };
  }, []);

  const idler = skills.filter((s) => secili.has(s.id)).map((s) => s.id);
  const baglanti = listeBaglantisi({ ad, idler });

  function degistir(id: string) {
    setKopyalandi(false);
    setSecili((s) => {
      const y = new Set(s);
      if (y.has(id)) y.delete(id);
      else y.add(id);
      return y;
    });
  }

  async function kopyala() {
    try {
      await navigator.clipboard.writeText(baglanti);
      setHata(false);
      setKopyalandi(true);
    } catch {
      setHata(true);
    }
  }

  return createPortal(
    <div
      className="perde"
      onMouseDown={(e) => {
        perdedeBasildi.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (perdedeBasildi.current && e.target === e.currentTarget) onKapat();
        perdedeBasildi.current = false;
      }}
    >
      <div className="onay paylas" role="dialog" aria-modal="true" aria-labelledby={baslikId}>
        <h3 id={baslikId}>{tr.paylasim.diyalogBaslik}</h3>
        <p className="meta">{tr.paylasim.diyalogAciklama}</p>
        <label className="paylas-alan">
          <span>{tr.paylasim.adEtiketi}</span>
          <input
            ref={adRef}
            type="text"
            maxLength={AD_EN_UZUN}
            placeholder={tr.paylasim.adPlaceholder}
            value={ad}
            onChange={(e) => {
              setKopyalandi(false);
              setAd(e.currentTarget.value);
            }}
          />
        </label>
        {skills.length === 0 ? (
          <p className="yer-tutucu">{tr.paylasim.paylasilacakYok}</p>
        ) : (
          <fieldset className="paylas-secim">
            <legend>
              {tr.paylasim.secimEtiketi} · {tr.paylasim.secimSayisi(idler.length, skills.length)}
            </legend>
            {skills.map((s) => (
              <label key={s.id} className="paylas-kutu">
                <input type="checkbox" checked={secili.has(s.id)} onChange={() => degistir(s.id)} />
                <span>{s.ad}</span>
              </label>
            ))}
          </fieldset>
        )}
        {kopyalandi && (
          <p className="paylas-bildirim" role="status">
            {tr.paylasim.kopyalandi}
          </p>
        )}
        {hata && (
          <>
            <p className="paylas-bildirim hata" role="alert">
              {tr.hatalar.kopyalanamadi}
            </p>
            <input className="paylas-baglanti" readOnly value={baglanti} onFocus={(e) => e.currentTarget.select()} />
          </>
        )}
        <div className="onay-eylemler">
          <button type="button" className="btn ghost" onClick={onKapat}>
            {tr.paylasim.kapat}
          </button>
          <button type="button" className="btn kur" disabled={idler.length === 0} onClick={() => void kopyala()}>
            {kopyalandi ? tr.dugmeler.kopyalandi : tr.paylasim.baglantiyiKopyala}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
