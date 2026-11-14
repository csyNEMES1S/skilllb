import { useMetinler } from "../i18n";
import { useDepo } from "../state/depo";

/** Örnek cümle satırı: cümle ve "Kopyala" düğmesi. Kopyalanınca "Kopyalandı" bildirimi çıkar. */
export function IstemSatiri({ metin }: { metin: string }) {
  const tr = useMetinler();
  const bildir = useDepo((d) => d.bildir);

  async function kopyala() {
    try {
      await navigator.clipboard.writeText(metin);
      bildir({ tur: "basari", metin: tr.dugmeler.kopyalandi });
    } catch {
      bildir({ tur: "hata", metin: tr.hatalar.kopyalanamadi });
    }
  }

  return (
    <div className="istem">
      <span className="istem-metin">“{metin}”</span>
      <button type="button" className="istem-kopyala" onClick={() => void kopyala()}>
        {tr.dugmeler.kopyala}
      </button>
    </div>
  );
}
