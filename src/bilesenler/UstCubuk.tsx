import { useEffect, useRef } from "react";
import logo from "../assets/logo.svg";
import { useMetinler } from "../i18n";
import { doluKategoriler } from "../lib/raflar";
import { useDepo } from "../state/depo";
import { DilSecici } from "./DilSecici";
import { HedefMenusu } from "./HedefMenusu";

/**
 * Üst çubuk: logo, Keşfet · Kategoriler · Kurulu (n), arama ve "Kurulacak yer ▾" menüsü.
 * Arama değeri depoda durur; başka bir ekranda yazmaya başlanınca Keşfet'e geçilir.
 * Ctrl+K arama kutusuna odaklanır, Esc aramayı temizler.
 */
export function UstCubuk() {
  const tr = useMetinler();
  const ekran = useDepo((d) => d.ekran);
  const kayitlar = useDepo((d) => d.kayitlar);
  const katalog = useDepo((d) => d.katalog);
  const arama = useDepo((d) => d.arama);
  const { git, aramaYap } = useDepo.getState();
  const araRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const tus = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLocaleLowerCase("en") === "k") {
        e.preventDefault();
        araRef.current?.focus();
        araRef.current?.select();
      }
    };
    window.addEventListener("keydown", tus);
    return () => window.removeEventListener("keydown", tus);
  }, []);

  const kuruluSayisi = new Set(kayitlar.map((k) => k.skill_id)).size;
  const sekme = (ad: string) => `ust-sekme${ekran.ad === ad ? " on" : ""}`;
  const ilkKategori = katalog ? doluKategoriler(katalog)[0]?.id : undefined;

  function ara(q: string) {
    aramaYap(q);
    if (q.trim() && useDepo.getState().ekran.ad !== "kesfet") git({ ad: "kesfet" });
  }

  return (
    <header className="ust">
      <button type="button" className="ust-logo" onClick={() => git({ ad: "kesfet" })}>
        <img src={logo} alt="" />
        {tr.uygulamaAdi}
      </button>
      <nav className="ust-sekmeler">
        <button type="button" className={sekme("kesfet")} onClick={() => ekran.ad !== "kesfet" && git({ ad: "kesfet" })}>
          {tr.ustCubuk.kesfet}
        </button>
        <button
          type="button"
          className={sekme("kategori")}
          disabled={!ilkKategori}
          onClick={() => ilkKategori && ekran.ad !== "kategori" && git({ ad: "kategori", id: ilkKategori })}
        >
          {tr.ustCubuk.kategoriler}
        </button>
        <button type="button" className={sekme("kurulu")} onClick={() => ekran.ad !== "kurulu" && git({ ad: "kurulu" })}>
          {tr.ustCubuk.kurulu(kuruluSayisi)}
        </button>
      </nav>
      <input
        ref={araRef}
        type="search"
        className="ust-ara"
        placeholder={tr.ustCubuk.araPlaceholder}
        aria-label={tr.ustCubuk.araPlaceholder}
        title={tr.ustCubuk.araKisayol}
        value={arama}
        onChange={(e) => ara(e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.preventDefault();
            aramaYap("");
          }
        }}
      />
      <HedefMenusu />
      <DilSecici />
    </header>
  );
}
