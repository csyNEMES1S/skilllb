import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { api } from "../api/tauri";
import App from "../App";
import { tr } from "../i18n/tr";
import { ornekKatalog, ornekSkill } from "../lib/ornekVeri";
import { baslangicDurumu, useDepo } from "../state/depo";

vi.mock("../api/tauri", async (asil) => {
  const gercek = await asil<typeof import("../api/tauri")>();
  return {
    ...gercek,
    api: {
      ...gercek.api,
      skillKur: vi.fn(),
      araclariBul: vi.fn(),
      kayitlariAl: vi.fn(),
    },
  };
});

const skillKur = vi.mocked(api.skillKur);

const PDF = ornekSkill({ id: "pdf-ustasi", ad: "PDF Ustası", kisaAciklama: "Faturalarını tek cümleyle tabloya çevir", haftaninSkilli: true, oneCikan: true });
const EXCEL = ornekSkill({ id: "excel-sihirbazi", ad: "Excel Sihirbazı", kisaAciklama: "Tablo temizle, grafik çiz", kategori: "veri-grafik", oneCikan: true });
const TASARIM = ornekSkill({
  id: "frontend-tasarim",
  ad: "Frontend Tasarım",
  kisaAciklama: "Özgün, şık arayüzler",
  kategori: "tasarim",
  uyumluluk: {
    claude: { durum: "calisir", sahibiDenedi: true },
    antigravity: { durum: "calismaz", neden: "Python gerekir", sahibiDenedi: true },
  },
});
const WORD = ornekSkill({ id: "word-belgesi", ad: "Word Belgesi", kisaAciklama: "Rapor ve dilekçe yaz", kategori: "belge-ofis" });

const ARACLAR = [
  { ad: "Claude Code", hedef: "claude" as const, bulundu: true, skill_klasoru: "C:/x/skills", not: null },
  { ad: "Antigravity", hedef: "antigravity" as const, bulundu: true, skill_klasoru: "C:/y/skills", not: null },
];

beforeEach(() => {
  skillKur.mockReset();
  useDepo.setState({
    ...baslangicDurumu(),
    ekran: { ad: "kesfet" },
    katalog: ornekKatalog([PDF, EXCEL, TASARIM, WORD]),
    araclar: ARACLAR,
    ayarlar: { secili_hedefler: ["claude", "antigravity"], ozel_yollar: {}, hepsine_kur: false, ilk_acilis_bitti: true },
    hedef: "claude",
  });
});

afterEach(() => {
  cleanup();
});

const kartAdlari = () => Array.from(document.querySelectorAll(".kart .kart-ad")).map((e) => e.textContent);

describe("Kesfet", () => {
  it("kesfet_haftanin_skilli_gorunur", () => {
    render(<App />);
    const hero = screen.getByRole("region", { name: tr.kesfet.haftaninSkilli });
    expect(within(hero).getByRole("heading", { name: "PDF Ustası" })).toBeTruthy();
    expect(within(hero).getByRole("button", { name: tr.kesfet.detay })).toBeTruthy();
    expect(within(hero).getByRole("button", { name: tr.dugmeler.kur })).toBeTruthy();

    fireEvent.click(within(hero).getByRole("button", { name: tr.kesfet.detay }));
    expect(useDepo.getState().ekran).toEqual({ ad: "skill", id: "pdf-ustasi" });
  });

  it("kesfet_arama_sonuclari", () => {
    render(<App />);
    expect(screen.getByRole("heading", { name: tr.raflar.yeniBaslayanlar })).toBeTruthy();

    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "excel" } });
    expect(screen.queryByRole("heading", { name: tr.raflar.yeniBaslayanlar })).toBeNull();
    expect(screen.queryByRole("region", { name: tr.kesfet.haftaninSkilli })).toBeNull();
    expect(kartAdlari()).toEqual(["Excel Sihirbazı"]);

    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "zzzz" } });
    expect(screen.getByText(tr.kesfet.aramaBos("zzzz"))).toBeTruthy();

    fireEvent.keyDown(screen.getByRole("searchbox"), { key: "Escape" });
    expect(useDepo.getState().arama).toBe("");
    expect(screen.getByRole("heading", { name: tr.raflar.yeniBaslayanlar })).toBeTruthy();
  });

  it("kesfet_uyumlu_filtre", () => {
    useDepo.setState({ hedef: "antigravity" });
    render(<App />);
    expect(kartAdlari()).toContain("Frontend Tasarım");
    expect(screen.getByText("Frontend Tasarım").closest(".kart")?.classList.contains("soluk")).toBe(true);

    fireEvent.click(screen.getByRole("switch", { name: tr.kesfet.yalnizUyumlular }));
    expect(kartAdlari()).not.toContain("Frontend Tasarım");
    expect(kartAdlari()).toContain("Excel Sihirbazı");
  });

  it("kesfet_kategori_cipi_suzer", () => {
    render(<App />);
    const cipler = screen.getByRole("group", { name: tr.kesfet.kategoriler });
    // Yalnız skill'i olan kategoriler + Tümü
    expect(within(cipler).getAllByRole("button").map((b) => b.textContent)).toEqual(["Tümü", "Belge & Ofis", "Tasarım", "Veri & Grafik"]);

    fireEvent.click(within(cipler).getByRole("button", { name: "Tasarım" }));
    expect(new Set(kartAdlari())).toEqual(new Set(["Frontend Tasarım"]));
  });

  it("kategori_ekrani_suzer", () => {
    render(<App />);
    const raf = screen.getByRole("region", { name: "Belge & Ofis" });
    fireEvent.click(within(raf).getByRole("button", { name: tr.kesfet.tumunuGor }));
    expect(useDepo.getState().ekran).toEqual({ ad: "kategori", id: "belge-ofis" });

    expect(screen.getByRole("heading", { level: 1 }).textContent).toContain("Belge & Ofis");
    expect(screen.getByText(tr.kategori.skillSayisi(2))).toBeTruthy();
    expect(new Set(kartAdlari())).toEqual(new Set(["PDF Ustası", "Word Belgesi"]));
  });

  it("kart_tiklamasi_skill_sayfasina_gider", () => {
    skillKur.mockReturnValue(new Promise(() => {}));
    render(<App />);
    const raf = screen.getByRole("region", { name: "Veri & Grafik" });
    const kart = within(raf).getByText("Excel Sihirbazı").closest(".kart") as HTMLElement;

    fireEvent.click(within(kart).getByRole("button", { name: tr.dugmeler.kur }));
    expect(useDepo.getState().ekran.ad).toBe("kesfet");
    expect(skillKur).toHaveBeenCalledTimes(1);

    fireEvent.click(kart.querySelector(".kart-meta") as HTMLElement);
    expect(useDepo.getState().ekran).toEqual({ ad: "skill", id: "excel-sihirbazi" });
  });

  it("hedef_menusu_yalniz_bulunan_ve_secili", () => {
    useDepo.setState({
      araclar: [...ARACLAR, { ad: "Claude Desktop", hedef: "claude-sohbet", bulundu: true, skill_klasoru: null, not: null }],
      ayarlar: { secili_hedefler: ["claude", "claude-sohbet"], ozel_yollar: {}, hepsine_kur: false, ilk_acilis_bitti: true },
    });
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: tr.ustCubuk.kurulacakYer(tr.hedefAdlari.claude) }));
    const menu = screen.getByRole("menu");
    expect(within(menu).getAllByRole("menuitemradio").map((b) => b.textContent?.replace("✓", ""))).toEqual([
      tr.hedefAdlari.claude,
      tr.hedefAdlari["claude-sohbet"],
    ]);
    fireEvent.click(within(menu).getByRole("menuitem", { name: tr.ustCubuk.araclariDegistir }));
    expect(useDepo.getState().ekran.ad).toBe("arac-secimi");
  });

  it("hedef_menusu_secim_bossa_bulunanlari_listeler", () => {
    useDepo.setState({ ayarlar: { secili_hedefler: [], ozel_yollar: {}, hepsine_kur: false, ilk_acilis_bitti: true } });
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: tr.ustCubuk.kurulacakYer(tr.hedefAdlari.claude) }));
    const menu = screen.getByRole("menu");
    expect(within(menu).getAllByRole("menuitemradio")).toHaveLength(2);
    expect(within(menu).queryByText(tr.ustCubuk.hedefYok)).toBeNull();
  });

  it("ctrl_k_aramaya_odaklanir", () => {
    render(<App />);
    fireEvent.keyDown(window, { key: "k", ctrlKey: true });
    expect(document.activeElement).toBe(screen.getByRole("searchbox"));
  });
});
