import { useEffect } from "react";
import { api } from "./api/tauri";
import { Bildirim } from "./bilesenler/Bildirim";
import { UstCubuk } from "./bilesenler/UstCubuk";
import { Acilis } from "./ekranlar/Acilis";
import { AracSecimi } from "./ekranlar/AracSecimi";
import { DesktopRehberi } from "./ekranlar/DesktopRehberi";
import { Kategori } from "./ekranlar/Kategori";
import { Kesfet } from "./ekranlar/Kesfet";
import { Kurulu } from "./ekranlar/Kurulu";
import { PaylasilanListe } from "./ekranlar/PaylasilanListe";
import { SkillSayfasi } from "./ekranlar/SkillSayfasi";
import { listeCoz } from "./lib/paylasim";
import { useDepo } from "./state/depo";

function Govde() {
  const ekran = useDepo((d) => d.ekran);
  switch (ekran.ad) {
    case "kesfet":
      return <Kesfet />;
    case "kategori":
      return <Kategori id={ekran.id} />;
    case "skill":
      return <SkillSayfasi id={ekran.id} />;
    case "rehber":
      return <DesktopRehberi id={ekran.id} />;
    case "kurulu":
      return <Kurulu />;
    case "liste":
      return <PaylasilanListe liste={ekran.liste} />;
    default:
      return null;
  }
}

function Ekran() {
  const ad = useDepo((d) => d.ekran.ad);
  const cevrimdisi = useDepo((d) => d.cevrimdisi);
  // Ekran değişince kaydırma başa dönsün.
  const ekranAnahtari = useDepo((d) => JSON.stringify(d.ekran));
  switch (ad) {
    case "acilis":
      return <Acilis />;
    case "arac-secimi":
      return <AracSecimi />;
    default:
      return (
        <div className="kabuk">
          <UstCubuk />
          {cevrimdisi && (
            <div className="serit" role="status">
              {cevrimdisi}
            </div>
          )}
          <main className="kabuk-govde" key={ekranAnahtari}>
            <Govde />
          </main>
        </div>
      );
  }
}

/** skilllb:// bağlantıları: açılıştaki bekleyen bağlantı ve uygulama açıkken gelenler. Geçersiz olanlar yok sayılır. */
function useListeBaglantilari() {
  useEffect(() => {
    const al = (b: string | null) => {
      const l = b ? listeCoz(b) : null;
      if (l) useDepo.setState({ bekleyenListe: l });
    };
    let bitti = false;
    let birak: (() => void) | undefined;
    api.listeOlayinaAbone(al).then(
      (f) => (bitti ? f() : (birak = f)),
      () => undefined,
    );
    api.bekleyenListeBaglantisi().then(al, () => undefined);
    return () => {
      bitti = true;
      birak?.();
    };
  }, []);

  // Liste, açılış ve araç seçimi bitip katalog yüklendikten sonra açılır.
  const bekleyen = useDepo((d) => d.bekleyenListe);
  const hazir = useDepo((d) => !!d.katalog && d.ekran.ad !== "acilis" && d.ekran.ad !== "arac-secimi");
  useEffect(() => {
    if (!bekleyen || !hazir) return;
    useDepo.setState({ bekleyenListe: undefined });
    useDepo.getState().git({ ad: "liste", liste: bekleyen });
  }, [bekleyen, hazir]);
}

function App() {
  useListeBaglantilari();
  const dil = useDepo((d) => d.dil);
  useEffect(() => {
    document.documentElement.lang = dil;
  }, [dil]);
  return (
    <>
      <Ekran />
      <Bildirim />
    </>
  );
}

export default App;
