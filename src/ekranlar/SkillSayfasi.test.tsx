import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { api, type Hedef } from "../api/tauri";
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
      rehberZip: vi.fn(),
      rehberliOnayla: vi.fn(),
      klasordeGoster: vi.fn(),
    },
  };
});

vi.mock("@tauri-apps/plugin-opener", () => ({ openUrl: vi.fn() }));

const yazici = vi.fn();

const PDF = ornekSkill({
  id: "pdf",
  ad: "PDF Ustası",
  readme: "# PDF işleme rehberi\n\nMetin.",
  ornekCumleler: ["Masaüstündeki fatura.pdf'teki tabloyu Excel'e çevir", "Bu üç PDF'i birleştir"],
  guvenlik: { betikler: ["scripts/a.py", "scripts/b.py"], agIpucu: false },
  benzerler: ["excel"],
});
const EXCEL = ornekSkill({ id: "excel", ad: "Excel Sihirbazı", kategori: "veri-grafik" });

function baslat(skill = PDF, hedef: Hedef = "claude") {
  useDepo.setState({
    ...baslangicDurumu(),
    ekran: { ad: "skill", id: skill.id },
    gecmis: [{ ad: "kesfet" }],
    katalog: ornekKatalog([skill, EXCEL]),
    araclar: [{ ad: "Claude Code", hedef: "claude", bulundu: true, skill_klasoru: "C:/x/skills", not: null }],
    hedef,
  });
  return render(<App />);
}

beforeEach(() => {
  vi.mocked(api.skillKur).mockReset();
  yazici.mockReset();
  yazici.mockResolvedValue(undefined);
  vi.mocked(openUrl).mockReset();
  vi.mocked(openUrl).mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", { value: { writeText: yazici }, configurable: true });
});

afterEach(() => {
  cleanup();
});

describe("SkillSayfasi", () => {
  it("skill_baslik_ve_kur", () => {
    baslat();
    expect(screen.getByRole("heading", { level: 1, name: /PDF Ustası/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: tr.dugmeler.kur })).toBeTruthy();
    expect(screen.getByText(tr.hedefeKurulacak.claude)).toBeTruthy();
  });

  it("skill_sekme_gecisi", () => {
    baslat();
    expect(screen.queryByRole("heading", { name: "PDF işleme rehberi" })).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: tr.skill.sekmeler.github }));
    expect(screen.getByRole("heading", { name: "PDF işleme rehberi" })).toBeTruthy();
    expect(screen.getByText(/extract\.py/)).toBeTruthy();
  });

  it("skill_kopyala", async () => {
    baslat();
    fireEvent.click(screen.getByRole("tab", { name: tr.skill.sekmeler.nasil }));
    fireEvent.click(screen.getAllByRole("button", { name: tr.dugmeler.kopyala })[0]);
    expect(yazici).toHaveBeenCalledWith("Masaüstündeki fatura.pdf'teki tabloyu Excel'e çevir");
    await waitFor(() => expect(useDepo.getState().bildirim?.metin).toBe(tr.dugmeler.kopyalandi));
  });

  it("skill_guvenlik_metni", () => {
    baslat();
    expect(screen.getByText("Bu skill 2 betik çalıştırır. İnternete bağlandığına dair bir iz yok.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: tr.skill.dosyalariGor }));
    expect(screen.getByRole("tab", { name: tr.skill.sekmeler.github }).getAttribute("aria-selected")).toBe("true");
  });

  it("skill_guvenlik_betiksiz", () => {
    baslat(ornekSkill({ id: "pdf", guvenlik: { betikler: [], agIpucu: false } }));
    expect(screen.getByText(tr.skill.betikYok)).toBeTruthy();
  });

  it("skill_kisitli_lisans", () => {
    baslat(ornekSkill({ id: "pdf", lisans: { spdx: null, durum: "kisitli" } }));
    expect(screen.getByText("Kısıtlı lisans: yalnızca kaynaktan indirilir")).toBeTruthy();
  });

  it("skill_lisans_yok", () => {
    baslat(ornekSkill({ id: "pdf", lisans: { spdx: null, durum: "yok" } }));
    expect(screen.getByText("Lisans belirtilmemiş")).toBeTruthy();
  });

  it("skill_ornekler_bos", () => {
    baslat();
    fireEvent.click(screen.getByRole("tab", { name: tr.skill.sekmeler.ornekler(0) }));
    expect(screen.getByText(tr.skill.orneklerBos)).toBeTruthy();
  });

  it("skill_video_ornegi_izle", () => {
    baslat(
      ornekSkill({
        id: "pdf",
        ornekler: [{ tur: "video", baslik: "Fatura videosu", uretici: "@ayse", url: "https://youtube.com/watch?v=1", kapak: "https://i.example.com/k.jpg" }],
      }),
    );
    fireEvent.click(screen.getByRole("tab", { name: tr.skill.sekmeler.ornekler(1) }));
    expect(screen.getByText("Fatura videosu")).toBeTruthy();
    expect(document.querySelector("iframe, video")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: tr.skill.izle }));
    expect(openUrl).toHaveBeenCalledWith("https://youtube.com/watch?v=1");
  });

  it("skill_benzer_tiklaninca_acilir", () => {
    baslat();
    fireEvent.click(screen.getByRole("button", { name: "Excel Sihirbazı" }));
    expect(useDepo.getState().ekran).toEqual({ ad: "skill", id: "excel" });
  });

  it("skill_sohbet_hedefinde_kur_rehbere_gider", () => {
    vi.mocked(api.rehberZip).mockResolvedValue("C:/veri/zip/pdf.zip");
    baslat(PDF, "claude-sohbet");
    fireEvent.click(screen.getByRole("button", { name: tr.dugmeler.kur }));
    expect(useDepo.getState().ekran).toEqual({ ad: "rehber", id: "pdf" });
  });

  it("skill_katalogda_yok", () => {
    useDepo.setState({ ...baslangicDurumu(), ekran: { ad: "skill", id: "yok" }, katalog: ornekKatalog([PDF]) });
    render(<App />);
    expect(screen.getByText(tr.skill.bulunamadi)).toBeTruthy();
  });

  it("skill_github_ac", () => {
    baslat();
    fireEvent.click(screen.getByRole("tab", { name: tr.skill.sekmeler.github }));
    fireEvent.click(screen.getByRole("button", { name: tr.skill.githubdaAc }));
    expect(openUrl).toHaveBeenCalledWith(PDF.kaynak.url);
  });

  it("skill_api_cagrilmaz", () => {
    baslat();
    expect(api.skillKur).not.toHaveBeenCalled();
  });
});
