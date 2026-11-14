// Dil listesi ve saf yardımcılar. (Depo bu dosyayı kullanır; `index.ts` depoyu kullanır. Döngü olmasın diye ayrı.)
// Yeni dil eklemek: `src/i18n/<kod>.ts` dosyasını en.ts'den kopyala, çevir, aşağıdaki iki listeye ekle.
import { en } from "./en";
import { tr, type Metinler } from "./tr";

export const DILLER = [
  { kod: "tr", ad: "Türkçe" },
  { kod: "en", ad: "English" },
] as const;

export type Dil = (typeof DILLER)[number]["kod"];

const METINLER: Record<Dil, Metinler> = { tr, en };

export function dilMi(v: unknown): v is Dil {
  return typeof v === "string" && DILLER.some((d) => d.kod === v);
}

/** İlk açılıştaki dil: tarayıcı dili "tr" ile başlıyorsa Türkçe, değilse İngilizce. */
export function varsayilanDil(tarayiciDili: string | undefined): Dil {
  return (tarayiciDili ?? "").toLowerCase().startsWith("tr") ? "tr" : "en";
}

export function tarayiciDili(): string | undefined {
  return typeof navigator === "undefined" ? undefined : navigator.language;
}

export function metinlerAl(dil: Dil): Metinler {
  return METINLER[dil] ?? tr;
}
