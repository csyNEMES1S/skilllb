// Uygulamanın tek durum deposu (zustand). Ekranlar arası geçiş basit bir yığınla yapılır.
import { create } from "zustand";
import { api, hataya, type AracBilgisi, type Ayarlar, type Hedef, type KurulumKaydi } from "../api/tauri";
import { metinlerAl, tarayiciDili, varsayilanDil, type Dil } from "../i18n/diller";
import { hataMetni } from "../i18n/tr";
import type { Katalog, KategoriId } from "../katalog/sema";
import type { Liste } from "../lib/paylasim";

export type Ekran =
  | { ad: "acilis" }
  | { ad: "arac-secimi" }
  | { ad: "kesfet" }
  | { ad: "kategori"; id: KategoriId }
  | { ad: "skill"; id: string }
  | { ad: "kurulu" }
  | { ad: "rehber"; id: string }
  | { ad: "liste"; liste: Liste };

export type BildirimVerisi = {
  tur: "basari" | "hata";
  metin: string;
  /** İsteğe bağlı bağlantı (ör. "Sohbette de kullanmak ister misin?" → rehber). */
  baglanti?: { metin: string; ekran: Ekran };
};

export type DepoDurumu = {
  ekran: Ekran;
  gecmis: Ekran[];
  katalog?: Katalog;
  /** Katalog önbellekten geldiyse gösterilecek çevrimdışı şerit metni. */
  cevrimdisi?: string;
  araclar: AracBilgisi[];
  ayarlar: Ayarlar;
  kayitlar: KurulumKaydi[];
  /** Sağ üst menüdeki seçili hedef. */
  hedef: Hedef;
  bildirim?: BildirimVerisi;
  /** Üst çubuktaki arama kutusunun değeri (Keşfet'te sonuç ızgarasını açar). */
  arama: string;
  /** "Yalnız uyumluları göster": açıkken seçili hedefte çalışmayan skill'ler gizlenir. */
  yalnizUyumlu: boolean;
  /** skilllb:// ile gelen, açılış bitince gösterilecek paylaşılan liste. */
  bekleyenListe?: Liste;
  /** Arayüz dili (ayarlarda kayıtlıysa o, değilse tarayıcı dili). */
  dil: Dil;
};

export type DepoEylemleri = {
  git(e: Ekran): void;
  geri(): void;
  /** Geçmişi silerek ekrana geçer (açılış → araç seçimi → keşfet gibi geri dönülmeyen geçişler). */
  sifirla(e: Ekran): void;
  /** Geçmişe eklemeden geçerli ekranı değiştirir (ör. Kategori ekranında başka kategoriye geçiş). */
  degistir(e: Ekran): void;
  aramaYap(q: string): void;
  uyumluAyarla(acik: boolean): void;
  hedefSec(h: Hedef): void;
  /** araclari_bul + kayitlari_al */
  yenile(): Promise<void>;
  bildir(b?: BildirimVerisi): void;
  /** Kurulumdan dönen kaydı listeye işler (aynı skill + hedef varsa değiştirir). */
  kayitEkle(k: KurulumKaydi): void;
  /** Dili değiştirir ve ayarlara kaydeder. */
  dilSec(dil: Dil): Promise<void>;
};

export const VARSAYILAN_AYARLAR: Ayarlar = { secili_hedefler: [], ozel_yollar: {}, hepsine_kur: false, ilk_acilis_bitti: false };

/** Deponun ilk hâli (testlerde `useDepo.setState(baslangicDurumu())` ile sıfırlanır). */
export function baslangicDurumu(): DepoDurumu {
  return {
    ekran: { ad: "acilis" },
    gecmis: [],
    katalog: undefined,
    cevrimdisi: undefined,
    araclar: [],
    ayarlar: { ...VARSAYILAN_AYARLAR, secili_hedefler: [], ozel_yollar: {} },
    kayitlar: [],
    hedef: "claude",
    bildirim: undefined,
    arama: "",
    yalnizUyumlu: false,
    bekleyenListe: undefined,
    dil: varsayilanDil(tarayiciDili()),
  };
}

export const useDepo = create<DepoDurumu & DepoEylemleri>()((set, get) => ({
  ...baslangicDurumu(),

  git: (e) => set((d) => ({ gecmis: [...d.gecmis, d.ekran], ekran: e })),
  geri: () =>
    set((d) => {
      const onceki = d.gecmis[d.gecmis.length - 1];
      return onceki ? { ekran: onceki, gecmis: d.gecmis.slice(0, -1) } : {};
    }),
  sifirla: (e) => set({ ekran: e, gecmis: [] }),
  degistir: (e) => set({ ekran: e }),
  aramaYap: (q) => set({ arama: q }),
  uyumluAyarla: (acik) => set({ yalnizUyumlu: acik }),
  hedefSec: (h) => set({ hedef: h }),

  yenile: async () => {
    try {
      const [araclar, kayitlar] = await Promise.all([api.araclariBul(), api.kayitlariAl()]);
      set({ araclar, kayitlar });
    } catch (e) {
      get().bildir({ tur: "hata", metin: hataMetni(hataya(e), metinlerAl(get().dil)) });
    }
  },

  dilSec: async (dil) => {
    const ayarlar = { ...get().ayarlar, dil };
    set({ dil, ayarlar });
    try {
      await api.ayarlariKaydet(ayarlar);
    } catch (e) {
      get().bildir({ tur: "hata", metin: hataMetni(hataya(e), metinlerAl(dil)) });
    }
  },

  bildir: (b) => set({ bildirim: b }),
  kayitEkle: (k) =>
    set((d) => ({
      kayitlar: [...d.kayitlar.filter((x) => !(x.skill_id === k.skill_id && x.hedef === k.hedef)), k],
    })),
}));

/** Tek tıkla kurulabilen hedefler (sohbet tarafı rehberlidir). */
export const TEK_TIK_HEDEFLER: Hedef[] = ["claude", "antigravity"];

/** Menülerde ve listelerde hedeflerin sırası. */
export const HEDEF_SIRASI: Hedef[] = ["claude", "antigravity", "claude-sohbet"];

/** Hedef bu bilgisayarda bulundu mu? */
export function hedefBulundu(araclar: AracBilgisi[], h: Hedef): boolean {
  return araclar.some((a) => a.hedef === h && a.bulundu);
}
