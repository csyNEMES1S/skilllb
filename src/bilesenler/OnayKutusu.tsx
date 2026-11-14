import { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import { useMetinler } from "../i18n";
import { ikinciTik } from "../lib/tik";

type Props = {
  baslik: string;
  metin: string;
  /** Onay düğmesinin metni. */
  evet: string;
  /** Vazgeç düğmesinin metni (varsayılan "Vazgeç"). */
  hayir?: string;
  /** Onay düğmesi silme gibi geri alınamaz bir iş yapıyorsa kırmızı görünür. */
  tehlikeli?: boolean;
  onEvet(): void;
  onHayir(): void;
};

/**
 * Ekranın ortasında açılan onay penceresi. Esc ya da dışarı tıklama "Vazgeç" sayılır.
 * Açılınca odak "Vazgeç"e gelir (Enter'a basılı kalan ya da tekrarlanan tuş üzerine yazmayı onaylamasın),
 * Tab pencere içinde döner, kapanınca odak açan öğeye geri verilir.
 */
export function OnayKutusu({ baslik, metin, evet, hayir, tehlikeli, onEvet, onHayir }: Props) {
  const tr = useMetinler();
  const baslikId = useId();
  const metinId = useId();
  const kutuRef = useRef<HTMLDivElement>(null);
  const hayirRef = useRef<HTMLButtonElement>(null);
  // Çağıranlar satır içi işlev veriyor; efekt her çizimde yeniden kurulup odağı çalmasın diye ref'te tutulur.
  const hayirFn = useRef(onHayir);
  hayirFn.current = onHayir;
  // Dışarı tıklama: basma ve bırakma perdede olmalı. Basışta kapatmak, bırakmanın alttaki karta düşüp
  // istemeden gezinmesine yol açıyordu.
  const perdedeBasildi = useRef(false);

  useEffect(() => {
    const onceki = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    hayirRef.current?.focus();
    const tus = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        hayirFn.current();
        return;
      }
      if (e.key !== "Tab" || !kutuRef.current) return;
      const odaklar = Array.from(kutuRef.current.querySelectorAll<HTMLElement>("button:not([disabled])"));
      if (odaklar.length === 0) return;
      const ilk = odaklar[0];
      const son = odaklar[odaklar.length - 1];
      const icinde = kutuRef.current.contains(document.activeElement);
      if (e.shiftKey && (document.activeElement === ilk || !icinde)) {
        e.preventDefault();
        son.focus();
      } else if (!e.shiftKey && (document.activeElement === son || !icinde)) {
        e.preventDefault();
        ilk.focus();
      }
    };
    window.addEventListener("keydown", tus);
    return () => {
      window.removeEventListener("keydown", tus);
      if (onceki?.isConnected) onceki.focus();
    };
  }, []);

  return createPortal(
    <div
      className="perde"
      onMouseDown={(e) => {
        perdedeBasildi.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (perdedeBasildi.current && e.target === e.currentTarget) onHayir();
        perdedeBasildi.current = false;
      }}
    >
      <div ref={kutuRef} className="onay" role="dialog" aria-modal="true" aria-labelledby={baslikId} aria-describedby={metinId}>
        <h3 id={baslikId}>{baslik}</h3>
        <p id={metinId}>{metin}</p>
        <div className="onay-eylemler">
          <button type="button" ref={hayirRef} className="btn ghost" onClick={onHayir}>
            {hayir ?? tr.dugmeler.iptal}
          </button>
          <button
            type="button"
            className={tehlikeli ? "btn del" : "btn kur"}
            onClick={(e) => {
              // Kutuyu açan tıklamanın çift tıklama eşi buraya düşüp onaylamasın.
              if (!ikinciTik(e)) onEvet();
            }}
          >
            {evet}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
