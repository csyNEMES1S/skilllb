import { Izgara } from "../bilesenler/Raf";
import { useMetinler } from "../i18n";
import type { KategoriId } from "../katalog/sema";
import { uyumluSuz } from "../lib/uyum";
import { useDepo } from "../state/depo";
import { KategoriCipleri, UyumluAnahtari } from "./Kesfet";

/** Tek kategorinin bütün skill'leri: başlıkta kategori adı ve skill sayısı, altta ızgara. */
export function Kategori({ id }: { id: KategoriId }) {
  const tr = useMetinler();
  const katalog = useDepo((d) => d.katalog);
  const hedef = useDepo((d) => d.hedef);
  const yalnizUyumlu = useDepo((d) => d.yalnizUyumlu);
  const { degistir, git } = useDepo.getState();

  if (!katalog) return <p className="yer-tutucu">{tr.katalog.yukleniyor}</p>;
  const ad = tr.kategoriAdlari[id] ?? katalog.kategoriler.find((k) => k.id === id)?.ad ?? id;
  const hepsi = katalog.skills.filter((s) => s.kategori === id);
  const gorunen = uyumluSuz(hepsi, hedef, yalnizUyumlu);

  return (
    <>
      <div className="kategori-ust">
        <h1>{ad}</h1>
        <span className="meta">{tr.kategori.skillSayisi(gorunen.length)}</span>
      </div>
      <div className="satir-ust">
        <KategoriCipleri
          katalog={katalog}
          secili={id}
          onSec={(yeni) => (yeni ? degistir({ ad: "kategori", id: yeni }) : git({ ad: "kesfet" }))}
        />
        <UyumluAnahtari gizlenen={hepsi.length - gorunen.length} />
      </div>
      {gorunen.length > 0 ? <Izgara skills={gorunen} /> : <p className="yer-tutucu">{hepsi.length > 0 ? tr.kesfet.filtreBos : tr.kategori.bos}</p>}
    </>
  );
}
