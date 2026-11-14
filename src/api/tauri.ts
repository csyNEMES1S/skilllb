// Tauri komutlarının (src-tauri/src/komutlar.rs) tipli sarmalayıcıları.
// Rust komutları `rename_all = "snake_case"` kullanır: argüman anahtarları snake_case gönderilir.
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import type { Skill } from "../katalog/sema";

export type Hedef = "claude" | "claude-sohbet" | "antigravity";
export type KayitDurumu = "etkin" | "kapali" | "rehberli";
export type KurulumKaydi = {
  skill_id: string;
  hedef: Hedef;
  sha: string;
  kurulma: string;
  durum: KayitDurumu;
  /** Yalnız `kayitlari_al` doldurur: kaydın klasörü yerinde mi? (false → "Klasör bulunamadı"; rehberli kayıtta null) */
  klasor_var?: boolean | null;
};
export type AracBilgisi = { ad: string; hedef: Hedef; bulundu: boolean; skill_klasoru: string | null; not: string | null };
export type Ayarlar = {
  secili_hedefler: Hedef[];
  ozel_yollar: Partial<Record<Hedef, string>>;
  hepsine_kur: boolean;
  ilk_acilis_bitti: boolean;
  /** Arayüz dili ("tr" | "en"); yoksa tarayıcı dili kullanılır. */
  dil?: string | null;
};
export type KatalogSonucu = { json: string; onbellekten: boolean; uyari: string | null };
export type ElleEklenmis = { ad: string; yol: string };
export type KurIstegi = { skill_id: string; repo: string; sha: string; yol: string; dosyalar: string[]; uzerine_yaz: boolean };

/** Rust'ın `Hata::tur()` değerleri; arayüz tarafında üretilen hatalar için "Bilinmiyor". */
export type HataTuru = "Ag" | "IzinReddi" | "IzinsizYol" | "Gecersiz" | "HedefDolu" | "AracYok" | "Io" | "Bilinmiyor";
export type HataYaniti = { tur: HataTuru | (string & {}); mesaj: string };

export function hataYanitiMi(e: unknown): e is HataYaniti {
  return typeof e === "object" && e !== null && typeof (e as HataYaniti).tur === "string" && typeof (e as HataYaniti).mesaj === "string";
}

/** `invoke`'un reddettiği değeri `HataYaniti`ne çevirir. */
export function hataya(e: unknown): HataYaniti {
  if (hataYanitiMi(e)) return { tur: e.tur, mesaj: e.mesaj };
  if (typeof e === "string") return { tur: "Bilinmiyor", mesaj: e };
  if (e instanceof Error) return { tur: "Bilinmiyor", mesaj: e.message };
  return { tur: "Bilinmiyor", mesaj: String(e) };
}

async function cagir<T>(komut: string, args?: Record<string, unknown>): Promise<T> {
  try {
    return await invoke<T>(komut, args);
  } catch (e) {
    throw hataya(e);
  }
}

export function kurIstegi(s: Skill, uzerineYaz = false): KurIstegi {
  return {
    skill_id: s.id,
    repo: s.kaynak.repo,
    sha: s.kaynak.sha,
    yol: s.kaynak.yol,
    dosyalar: s.dosyalar.map((d) => d.yol),
    uzerine_yaz: uzerineYaz,
  };
}

export const api = {
  araclariBul: (): Promise<AracBilgisi[]> => cagir("araclari_bul"),
  katalogYukle: (): Promise<KatalogSonucu> => cagir("katalog_yukle"),
  ayarlariAl: (): Promise<Ayarlar> => cagir("ayarlari_al"),
  ayarlariKaydet: (ayarlar: Ayarlar): Promise<void> => cagir("ayarlari_kaydet", { ayarlar }),
  kayitlariAl: (): Promise<KurulumKaydi[]> => cagir("kayitlari_al"),
  skillKur: (h: Hedef, s: Skill, uzerineYaz = false): Promise<KurulumKaydi> =>
    cagir("skill_kur", { hedef: h, istek: kurIstegi(s, uzerineYaz) }),
  skillKaldir: (h: Hedef, skillId: string): Promise<void> => cagir("skill_kaldir", { hedef: h, skill_id: skillId }),
  skillKapat: (h: Hedef, skillId: string): Promise<void> => cagir("skill_kapat", { hedef: h, skill_id: skillId }),
  skillAc: (h: Hedef, skillId: string): Promise<void> => cagir("skill_ac", { hedef: h, skill_id: skillId }),
  elleEklenenler: (h: Hedef): Promise<ElleEklenmis[]> => cagir("elle_eklenenler", { hedef: h }),
  /** Claude Desktop sohbet tarafı için zip hazırlar; zip'in tam yolunu döndürür. */
  rehberZip: (s: Skill): Promise<string> => cagir("rehber_zip", { istek: kurIstegi(s) }),
  rehberliOnayla: (skillId: string, sha: string): Promise<KurulumKaydi> => cagir("rehberli_onayla", { skill_id: skillId, sha }),
  rehberliKaldir: (skillId: string): Promise<void> => cagir("rehberli_kaldir", { skill_id: skillId }),
  klasorUyarisi: (yol: string): Promise<string | null> => cagir("klasor_uyarisi", { yol }),
  klasordeGoster: (yol: string): Promise<void> => cagir("klasorde_goster", { yol }),
  yedekKlasorunuAc: (): Promise<void> => cagir("yedek_klasorunu_ac"),
  /** Uygulama bir skilllb:// bağlantısıyla açıldıysa o bağlantı (bir kez verilir). */
  bekleyenListeBaglantisi: (): Promise<string | null> => cagir("bekleyen_liste_baglantisi"),
  /** Uygulama açıkken gelen skilllb:// bağlantıları (Rust "liste-acildi" olayı). Aboneliği bitiren işlevi döndürür. */
  listeOlayinaAbone: (f: (baglanti: string) => void): Promise<() => void> =>
    listen<string>("liste-acildi", (e) => {
      if (typeof e.payload === "string") f(e.payload);
    }),
};
