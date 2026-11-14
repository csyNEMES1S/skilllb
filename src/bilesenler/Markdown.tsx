import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { openUrl } from "@tauri-apps/plugin-opener";
import type { Skill } from "../katalog/sema";

export type MarkdownKaynagi = Pick<Skill["kaynak"], "repo" | "sha" | "yol">;

/** Yalnız `https:` adresleri güvenli sayılır (opener izni ve CSP de yalnız bunlara açık). */
export function httpsMi(adres: string | undefined | null): adres is string {
  if (!adres) return false;
  try {
    return new URL(adres).protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * README'deki görselin gösterilecek adresi. https adresler olduğu gibi kalır; göreli yollar skill'in
 * kaynak klasörüne göre raw.githubusercontent.com adresine çevrilir. Başka şemalar, "//" ile başlayan,
 * kökten ("/") başlayan, ters bölü içeren ya da ".." parçası olan yollar için null döner (gösterilmez).
 */
export function gorselAdresi(src: string | undefined | null, k: MarkdownKaynagi): string | null {
  if (!src) return null;
  if (/^[a-z][a-z0-9+.-]*:/i.test(src)) return httpsMi(src) ? src : null;
  if (src.startsWith("/") || src.includes("\\")) return null;
  const yalin = src.split(/[?#]/)[0];
  const parcalar: string[] = [];
  for (const ham of yalin.split("/")) {
    let p: string;
    try {
      p = decodeURIComponent(ham);
    } catch {
      return null;
    }
    if (p === "" || p === ".") continue;
    if (p === ".." || p.includes("/") || p.includes("\\") || /[\u0000-\u001f\u007f]/.test(p)) return null;
    parcalar.push(p);
  }
  if (parcalar.length === 0) return null;
  const kodla = (l: string[]) => l.map(encodeURIComponent).join("/");
  return `https://raw.githubusercontent.com/${kodla(k.repo.split("/"))}/${encodeURIComponent(k.sha)}/${kodla(k.yol.split("/"))}/${kodla(parcalar)}`;
}

function bilesenler(k: MarkdownKaynagi): Components {
  return {
    a: ({ href, children }) =>
      httpsMi(href) ? (
        <a
          href={href}
          title={href}
          onClick={(e) => {
            e.preventDefault();
            openUrl(href).catch(() => undefined);
          }}
        >
          {children}
        </a>
      ) : (
        <span className="md-duz">{children}</span>
      ),
    img: ({ src, alt }) => {
      const adres = gorselAdresi(src, k);
      return adres ? <img src={adres} alt={alt ?? ""} loading="lazy" decoding="async" referrerPolicy="no-referrer" /> : null;
    },
  };
}

/**
 * Skill README'si. Ham HTML kapalıdır (`skipHtml`, rehype-raw yok). Yalnız https bağlantılar tıklanabilir
 * ve dış tarayıcıda açılır; öbür bağlantılar düz metin olarak kalır.
 */
export function Markdown({ metin, kaynak }: { metin: string; kaynak: MarkdownKaynagi }) {
  return (
    <div className="md">
      <ReactMarkdown skipHtml remarkPlugins={[remarkGfm]} components={bilesenler(kaynak)}>
        {metin}
      </ReactMarkdown>
    </div>
  );
}
