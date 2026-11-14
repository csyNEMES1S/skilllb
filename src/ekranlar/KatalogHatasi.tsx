import logo from "../assets/logo.svg";
import { useMetinler } from "../i18n";

/** Katalog indirilemedi ve önbellek de yok: ne olduğunu söyler, "Tekrar dene" sunar. */
export function KatalogHatasi({ mesaj, onTekrar }: { mesaj: string; onTekrar(): void }) {
  const tr = useMetinler();
  return (
    <div className="acilis">
      <img className="acilis-logo" src={logo} alt={tr.acilis.logo} />
      <div className="katalog-hatasi" role="alert">
        <h2>{tr.katalog.hataBaslik}</h2>
        <p>{mesaj}</p>
        <button type="button" className="btn kur" onClick={onTekrar}>
          {tr.dugmeler.tekrarDene}
        </button>
      </div>
    </div>
  );
}
