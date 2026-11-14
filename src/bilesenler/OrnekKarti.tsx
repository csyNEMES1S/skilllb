import { useState } from "react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { useMetinler } from "../i18n";
import type { Ornek } from "../katalog/sema";
import { httpsMi } from "./Markdown";

/**
 * Örnek galerisindeki tek kart. Görsel örnekte görselin kendisi, video örneğinde yalnız kapak gösterilir;
 * video gömülmez, "İzle ↗" dış tarayıcıda açar.
 */
export function OrnekKarti({ ornek }: { ornek: Ornek }) {
  const tr = useMetinler();
  const [bozuk, setBozuk] = useState(false);
  const gorsel = ornek.tur === "video" ? ornek.kapak : (ornek.kapak ?? ornek.url);
  const goster = !bozuk && httpsMi(gorsel);
  return (
    <figure className="ornek">
      <div className="ornek-gorsel">
        {goster ? (
          <img src={gorsel} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setBozuk(true)} />
        ) : (
          <span aria-hidden="true">{ornek.tur === "video" ? "▶" : "▢"}</span>
        )}
        {ornek.tur === "video" && goster && (
          <span className="ornek-oynat" aria-hidden="true">
            ▶
          </span>
        )}
      </div>
      <figcaption className="ornek-alt">
        <b>{ornek.baslik}</b>
        {ornek.uretici && <small>{ornek.uretici}</small>}
        {ornek.tur === "video" && httpsMi(ornek.url) && (
          <button type="button" className="ornek-izle" onClick={() => openUrl(ornek.url).catch(() => undefined)}>
            {tr.skill.izle}
          </button>
        )}
      </figcaption>
    </figure>
  );
}
