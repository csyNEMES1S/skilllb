import { useEffect, useRef, useState } from "react";
import { useMetinler } from "../i18n";
import { HEDEF_SIRASI, hedefBulundu, useDepo } from "../state/depo";

/**
 * Sağ üstteki "Kurulacak yer: … ▾" menüsü. Yalnız bu bilgisayarda bulunan ve araç seçiminde
 * seçilmiş hedefleri (hiçbiri seçilmediyse bulunanların hepsini) listeler; en altta araç seçimine dönen "Araçları değiştir…" vardır.
 */
export function HedefMenusu() {
  const tr = useMetinler();
  const araclar = useDepo((d) => d.araclar);
  const secili = useDepo((d) => d.ayarlar.secili_hedefler);
  const hedef = useDepo((d) => d.hedef);
  const { git, hedefSec } = useDepo.getState();

  const [acik, setAcik] = useState(false);
  const kokRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!acik) return;
    const kapat = (e: MouseEvent) => {
      if (!kokRef.current?.contains(e.target as Node)) setAcik(false);
    };
    const tus = (e: KeyboardEvent) => e.key === "Escape" && setAcik(false);
    window.addEventListener("mousedown", kapat);
    window.addEventListener("keydown", tus);
    return () => {
      window.removeEventListener("mousedown", kapat);
      window.removeEventListener("keydown", tus);
    };
  }, [acik]);

  const bulunan = HEDEF_SIRASI.filter((h) => hedefBulundu(araclar, h));
  const seciliBulunan = bulunan.filter((h) => secili.includes(h));
  // Araç seçiminde hiçbiri seçilmeden devam edildiyse (secili_hedefler boş) menü boş kalmasın: bulunanların hepsi listelenir.
  const secenekler = seciliBulunan.length > 0 ? seciliBulunan : bulunan;

  return (
    <div className="ust-hedef" ref={kokRef}>
      <button
        type="button"
        className="pill"
        aria-haspopup="menu"
        aria-expanded={acik}
        title={tr.ustCubuk.hedefMenusu}
        onClick={() => setAcik((a) => !a)}
      >
        {tr.ustCubuk.kurulacakYer(tr.hedefAdlari[hedef])}
      </button>
      {acik && (
        <div className="menu" role="menu">
          {secenekler.length === 0 && <span className="menu-bos">{tr.ustCubuk.hedefYok}</span>}
          {secenekler.map((h) => (
            <button
              key={h}
              type="button"
              role="menuitemradio"
              aria-checked={h === hedef}
              onClick={() => {
                hedefSec(h);
                setAcik(false);
              }}
            >
              {tr.hedefAdlari[h]}
              {h === hedef && <span aria-hidden="true">✓</span>}
            </button>
          ))}
          <hr />
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setAcik(false);
              git({ ad: "arac-secimi" });
            }}
          >
            {tr.ustCubuk.araclariDegistir}
          </button>
        </div>
      )}
    </div>
  );
}
