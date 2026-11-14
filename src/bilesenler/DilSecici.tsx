import { DILLER, dilMi, useDil, useMetinler } from "../i18n";
import { useDepo } from "../state/depo";

/** Küçük "TR ▾ / EN ▾" dil menüsü (üst çubuk ve araç seçimi). Seçim ayarlara kaydedilir. */
export function DilSecici() {
  const tr = useMetinler();
  const dil = useDil();
  const dilSec = useDepo((d) => d.dilSec);
  return (
    <select
      className="dil-secici"
      aria-label={tr.dilSecici.etiket}
      title={tr.dilSecici.etiket}
      value={dil}
      onChange={(e) => {
        const v = e.currentTarget.value;
        if (dilMi(v)) void dilSec(v);
      }}
    >
      {DILLER.map((d) => (
        <option key={d.kod} value={d.kod} title={d.ad}>
          {d.kod.toUpperCase()} · {d.ad}
        </option>
      ))}
    </select>
  );
}
