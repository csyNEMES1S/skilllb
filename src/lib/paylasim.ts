// Paylaşılan skill listeleri: bağlantı üretme, çözme ve katalogla eşleme.
// Bağlantıda yalnız skill id'leri ve isteğe bağlı bir ad taşınır; kurulum her zaman uygulamanın kendi kataloğundan yapılır.
import type { Katalog, Skill } from "../katalog/sema";

export type Liste = { ad: string; idler: string[] };

export const LISTE_SAYFASI = "https://csynemes1s.github.io/skilllb-katalog/liste.html";
const SAYFA_KOKENI = "https://csynemes1s.github.io";
const SAYFA_YOLU = "/skilllb-katalog/liste.html";

const ID_DESENI = /^[a-z0-9][a-z0-9-]{0,63}$/;
export const EN_FAZLA_ID = 100;
export const AD_EN_UZUN = 60;
/** Rust tarafındaki sınırla aynı; daha uzun girdiye bakılmaz. */
const GIRDI_EN_UZUN = 4096;

/** C0/C1 denetim karakterleri, satır/paragraf ayırıcıları ve görünmez biçim karakterleri
 * (sıfır genişlikli karakterler, yön değiştiriciler, BOM, yumuşak tire). */
const denetimMi = (n: number) =>
  n < 0x20 ||
  (n >= 0x7f && n <= 0x9f) ||
  n === 0xad ||
  (n >= 0x200b && n <= 0x200f) ||
  (n >= 0x2028 && n <= 0x202e) ||
  (n >= 0x2060 && n <= 0x2069) ||
  n === 0xfeff;

/** Güvenilmez adı temizler: denetim ve görünmez biçim karakterleri silinir, en çok 60 karakter (kod noktası) kalır. */
export function adTemizle(ham: string): string {
  const temiz = Array.from(ham).filter((c) => !denetimMi(c.codePointAt(0) ?? 0)).join("").trim();
  return Array.from(temiz).slice(0, AD_EN_UZUN).join("").trim();
}

/** Geçersiz ve yinelenen id'leri atar, en çok 100 id bırakır. */
function idleriTemizle(idler: string[]): string[] {
  const sonuc: string[] = [];
  for (const id of idler) {
    if (sonuc.length >= EN_FAZLA_ID) break;
    if (ID_DESENI.test(id) && !sonuc.includes(id)) sonuc.push(id);
  }
  return sonuc;
}

function parametreler(l: Liste): string {
  const idler = idleriTemizle(l.idler);
  const ad = adTemizle(l.ad);
  return `v=1&s=${idler.join(",")}${ad ? `&ad=${encodeURIComponent(ad)}` : ""}`;
}

/** https://…/liste.html#v=1&s=…&ad=… */
export function listeBaglantisi(l: Liste): string {
  return `${LISTE_SAYFASI}#${parametreler(l)}`;
}

/** skilllb://liste?v=1&s=…&ad=… (liste sayfasındaki "SkillLB'de aç" düğmesinin adresi). */
export function derinBaglanti(l: Liste): string {
  return `skilllb://liste?${parametreler(l)}`;
}

function parametrelerdenListe(p: URLSearchParams): Liste | null {
  if (p.get("v") !== "1") return null;
  const idler = idleriTemizle((p.get("s") ?? "").split(","));
  if (idler.length === 0) return null;
  return { ad: adTemizle(p.get("ad") ?? ""), idler };
}

/**
 * https liste.html adresini, skilllb:// adresini ya da bunlardan birini içeren yapıştırılmış metni kabul eder.
 * Başka bir alan adı, şema ya da geçersiz liste için null döner.
 */
export function listeCoz(girdi: string): Liste | null {
  if (typeof girdi !== "string" || girdi.length > GIRDI_EN_UZUN) return null;
  // Yapıştırılan metnin içindeki ilk bağlantıyı al ("Şu listeye bak: https://…").
  const eslesme = /(?:https:\/\/|skilllb:\/\/)\S+/i.exec(girdi.trim());
  if (!eslesme) return null;
  const metin = eslesme[0].replace(/[)\]>"'.,;]+$/, "");
  let url: URL;
  try {
    url = new URL(metin);
  } catch {
    return null;
  }
  if (url.protocol === "skilllb:") {
    // "skilllb://liste?…": WHATWG ayrıştırıcısında "liste" host olarak gelir. Kullanıcı adı, port ya da
    // ek yol ("liste/x") kabul edilmez; yalnız sondaki "/" (Windows bazen ekler) yok sayılır.
    if (url.username || url.password) return null;
    const yer = (url.host + url.pathname).replace(/^\/+/, "").replace(/\/+$/, "").toLowerCase();
    if (yer !== "liste") return null;
    return parametrelerdenListe(url.searchParams);
  }
  if (url.protocol !== "https:" || url.origin !== SAYFA_KOKENI || url.pathname !== SAYFA_YOLU) return null;
  if (url.username || url.password) return null;
  return parametrelerdenListe(new URLSearchParams(url.hash.replace(/^#/, "")));
}

/** Listedeki id'leri katalogla eşler; katalogda olmayanlar `bilinmeyen`e düşer. Sıra korunur. */
export function listeEsle(l: Liste, k: Katalog): { bulunan: Skill[]; bilinmeyen: string[] } {
  const bulunan: Skill[] = [];
  const bilinmeyen: string[] = [];
  for (const id of l.idler) {
    const s = k.skills.find((x) => x.id === id);
    if (s) bulunan.push(s);
    else bilinmeyen.push(id);
  }
  return { bulunan, bilinmeyen };
}
