import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { api } from "../api/tauri";
import { DilSecici } from "../bilesenler/DilSecici";
import { ornekSkill } from "../lib/ornekVeri";
import { ornekCumlelerCevrili, yerelSkill } from "../lib/skillMetni";
import { baslangicDurumu, useDepo } from "../state/depo";
import { en } from "./en";
import { DILLER, metinlerAl, varsayilanDil } from "./diller";
import { hataMetni, tr } from "./tr";

vi.mock("../api/tauri", async (asil) => {
  const gercek = await asil<typeof import("../api/tauri")>();
  return { ...gercek, api: { ...gercek.api, ayarlariKaydet: vi.fn() } };
});

/** Nesnenin yaprak yolları ve türleri ("a.b": "string" | "function" | "boolean" | "array"). */
function yapraklar(o: unknown, onek = ""): Record<string, string> {
  if (Array.isArray(o)) return { [onek]: "array" };
  if (typeof o !== "object" || o === null) return { [onek]: typeof o };
  return Object.assign({}, ...Object.entries(o).map(([k, v]) => yapraklar(v, onek ? `${onek}.${k}` : k)));
}

beforeEach(() => {
  vi.mocked(api.ayarlariKaydet).mockReset();
  vi.mocked(api.ayarlariKaydet).mockResolvedValue(undefined);
  useDepo.setState(baslangicDurumu());
});
afterEach(cleanup);

describe("diller", () => {
  it("en_tum_anahtarlar_var", () => {
    // Tip denetimi `en: Metinler` ile yapılır; burada çalışma anında da karşılaştırılır.
    expect(yapraklar(en)).toEqual(yapraklar(tr));
    for (const d of DILLER) expect(Object.keys(yapraklar(metinlerAl(d.kod)))).toEqual(Object.keys(yapraklar(tr)));
    expect(en.dugmeler.kur).toBe("Install");
  });

  it("dil_varsayilan_tarayici_dili", () => {
    expect(varsayilanDil("tr-TR")).toBe("tr");
    expect(varsayilanDil("tr")).toBe("tr");
    expect(varsayilanDil("TR")).toBe("tr");
    expect(varsayilanDil("en-US")).toBe("en");
    expect(varsayilanDil("de-DE")).toBe("en");
    expect(varsayilanDil(undefined)).toBe("en");
  });

  it("dil_secimi_kaydedilir", async () => {
    useDepo.setState({ ayarlar: { secili_hedefler: ["claude"], ozel_yollar: {}, hepsine_kur: true, ilk_acilis_bitti: true } });
    render(<DilSecici />);
    const secici = screen.getByRole("combobox", { name: tr.dilSecici.etiket });
    fireEvent.change(secici, { target: { value: "en" } });
    await waitFor(() => expect(api.ayarlariKaydet).toHaveBeenCalledTimes(1));
    expect(api.ayarlariKaydet).toHaveBeenCalledWith({ secili_hedefler: ["claude"], ozel_yollar: {}, hepsine_kur: true, ilk_acilis_bitti: true, dil: "en" });
    expect(useDepo.getState().dil).toBe("en");
    expect(screen.getByRole("combobox", { name: en.dilSecici.etiket })).toBeTruthy();
    // Bilinmeyen değer yok sayılır.
    fireEvent.change(secici, { target: { value: "de" } });
    expect(api.ayarlariKaydet).toHaveBeenCalledTimes(1);
  });

  it("ingilizce_aciklama_yedek_sirasi", () => {
    const temel = ornekSkill({ ad: "PDF Ustası", kisaAciklama: "PDF oku", neIseYarar: ["Tablo çıkarır"], ornekCumleler: ["Birleştir"] });
    // 1) `en` alanı
    const cevrili = { ...temel, aciklamaOrijinal: "Original description", en: { ad: "PDF Master", kisaAciklama: "Read PDFs", ornekCumleler: ["Merge"] } };
    expect(yerelSkill(cevrili, "en")).toMatchObject({ ad: "PDF Master", kisaAciklama: "Read PDFs", neIseYarar: [], ornekCumleler: ["Merge"] });
    expect(ornekCumlelerCevrili(cevrili, "en")).toBe(true);
    // 2) SKILL.md'nin özgün açıklaması
    const orijinal = { ...temel, aciklamaOrijinal: "Original description" };
    expect(yerelSkill(orijinal, "en")).toMatchObject({ ad: "PDF Ustası", kisaAciklama: "Original description", neIseYarar: [], ornekCumleler: ["Birleştir"] });
    expect(ornekCumlelerCevrili(orijinal, "en")).toBe(false);
    // 3) Türkçe metin
    expect(yerelSkill(temel, "en")).toMatchObject({ kisaAciklama: "PDF oku", neIseYarar: ["Tablo çıkarır"] });
    // Türkçe arayüzde hiçbir şey değişmez; kurulum bilgileri kopyada aynı kalır.
    expect(yerelSkill(cevrili, "tr")).toBe(cevrili);
    expect(yerelSkill(cevrili, "en").kaynak).toBe(cevrili.kaynak);
  });

  it("hata_metni_dile_gore", () => {
    const h = { tur: "IzinReddi", mesaj: "Bu klasöre yazılamadı: x." };
    expect(hataMetni(h, tr)).toBe("Bu klasöre yazılamadı: x.");
    expect(hataMetni(h, en)).toBe(`${en.hatalar.turler.IzinReddi} (Bu klasöre yazılamadı: x.)`);
    expect(hataMetni({ tur: "Ag", mesaj: "" }, en)).toBe(en.hatalar.turler.Ag);
    expect(hataMetni({ tur: "Bilinmiyor", mesaj: "x" }, en)).toBe(`${en.hatalar.beklenmeyen} (x)`);
  });
});
