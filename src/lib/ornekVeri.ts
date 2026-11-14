// Testler için örnek skill, kayıt ve katalog üreticileri.
import type { KurulumKaydi } from "../api/tauri";
import { KATEGORILER, type Katalog, type Skill } from "../katalog/sema";

export const SHA_A = "a".repeat(40);
export const SHA_B = "b".repeat(40);

export function ornekSkill(degisen: Partial<Skill> = {}): Skill {
  const id = degisen.id ?? "pdf-ustasi";
  return {
    id,
    ad: "PDF Ustası",
    kisaAciklama: "PDF oku, birleştir, form doldur",
    neIseYarar: ["Taranmış faturalardaki tabloyu çıkarır"],
    kategori: "belge-ofis",
    kaynak: { repo: "anthropics/skills", yol: `skills/${id}`, dal: "main", sha: SHA_A, url: `https://github.com/anthropics/skills/tree/${SHA_A}/skills/${id}` },
    gorseller: { onceSonra: [] },
    ornekCumleler: ["Masaüstündeki fatura.pdf'teki tabloyu Excel'e çevir"],
    nasilKullanilir: {},
    uyumluluk: {
      claude: { durum: "calisir", sahibiDenedi: true },
      antigravity: { durum: "bilinmiyor", sahibiDenedi: false },
    },
    dogrulandi: true,
    oneCikan: false,
    haftaninSkilli: false,
    ornekler: [],
    benzerler: [],
    otomatikGuncelle: false,
    surum: "1.4",
    guncellemeTarihi: "2026-11-10T10:00:00Z",
    lisans: { spdx: "Apache-2.0", durum: "acik" },
    yildiz: 18000,
    yazar: "anthropics",
    readme: "# PDF",
    dosyalar: [{ yol: "SKILL.md", boyut: 100 }, { yol: "scripts/extract.py", boyut: 200 }],
    boyut: 300,
    guvenlik: { betikler: ["scripts/extract.py"], agIpucu: false },
    ...degisen,
  };
}

export function ornekKayit(degisen: Partial<KurulumKaydi> = {}): KurulumKaydi {
  return { skill_id: "pdf-ustasi", hedef: "claude", sha: SHA_A, kurulma: "2026-11-10T10:00:00Z", durum: "etkin", ...degisen };
}

export function ornekKatalog(skills: Skill[]): Katalog {
  return { surum: 1, olusturulma: "2026-11-14T00:00:00Z", kategoriler: KATEGORILER, skills };
}
