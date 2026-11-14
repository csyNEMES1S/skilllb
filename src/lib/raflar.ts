import { tr, type Metinler } from "../i18n/tr";
import { KatalogSemasi, type Katalog, type KategoriId, type Skill } from "../katalog/sema";

export type Raf = { baslik: string; kategori?: KategoriId; skills: Skill[] };

const RAF_EN_FAZLA = 8;

/** Sıra: "Yeni başlayanlar için" (öne çıkanlar), ardından skill'i olan her kategori. Her rafta en fazla 8 skill. */
export function raflariOlustur(k: Katalog, t: Metinler): { haftanin?: Skill; raflar: Raf[] } {
  const raflar: Raf[] = [];
  const oneCikan = k.skills.filter((s) => s.oneCikan);
  if (oneCikan.length > 0) raflar.push({ baslik: t.raflar.yeniBaslayanlar, skills: oneCikan.slice(0, RAF_EN_FAZLA) });
  for (const kat of k.kategoriler) {
    const skills = k.skills.filter((s) => s.kategori === kat.id);
    if (skills.length > 0) raflar.push({ baslik: t.kategoriAdlari[kat.id] ?? kat.ad, kategori: kat.id, skills: skills.slice(0, RAF_EN_FAZLA) });
  }
  return { haftanin: k.skills.find((s) => s.haftaninSkilli), raflar };
}

/** Katalog sırasıyla, en az bir skill'i olan kategoriler. */
export function doluKategoriler(k: Katalog): Katalog["kategoriler"][number][] {
  const dolu = new Set(k.skills.map((s) => s.kategori));
  return k.kategoriler.filter((kat) => dolu.has(kat.id));
}

export function katalogAyristir(json: string, t: Metinler = tr): { ok: true; katalog: Katalog } | { ok: false; hata: string } {
  let ham: unknown;
  try {
    ham = JSON.parse(json);
  } catch {
    return { ok: false, hata: t.hatalar.katalogOkunamadi };
  }
  const r = KatalogSemasi.safeParse(ham);
  if (r.success) return { ok: true, katalog: r.data };
  const ilk = r.error.issues[0];
  const yer = ilk && ilk.path.length > 0 ? ` (${ilk.path.join(".")}: ${ilk.message})` : ilk ? ` (${ilk.message})` : "";
  return { ok: false, hata: t.hatalar.katalogGecersiz + yer };
}
