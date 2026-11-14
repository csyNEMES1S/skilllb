import { useEffect } from "react";
import { useMetinler } from "../i18n";
import { useDepo } from "../state/depo";

const SURE_MS = 6000;

/** Sağ altta beliren kısa bildirim. Başarı bildirimleri kendiliğinden kapanır, hatalar kapatılana kadar kalır. */
export function Bildirim() {
  const tr = useMetinler();
  const bildirim = useDepo((d) => d.bildirim);
  const bildir = useDepo((d) => d.bildir);
  const git = useDepo((d) => d.git);

  useEffect(() => {
    if (!bildirim || bildirim.tur === "hata" || bildirim.baglanti) return;
    const z = window.setTimeout(() => bildir(undefined), SURE_MS);
    return () => window.clearTimeout(z);
  }, [bildirim, bildir]);

  if (!bildirim) return null;
  return (
    <div className={`bildirim ${bildirim.tur}`} role={bildirim.tur === "hata" ? "alert" : "status"}>
      <div className="bildirim-metin">
        <span>{bildirim.metin}</span>
        {bildirim.baglanti && (
          <button
            type="button"
            className="bildirim-baglanti"
            onClick={() => {
              const hedef = bildirim.baglanti!.ekran;
              bildir(undefined);
              git(hedef);
            }}
          >
            {bildirim.baglanti.metin} →
          </button>
        )}
      </div>
      <button type="button" className="bildirim-kapat" aria-label={tr.dugmeler.kapat} title={tr.dugmeler.kapat} onClick={() => bildir(undefined)}>
        ×
      </button>
    </div>
  );
}
