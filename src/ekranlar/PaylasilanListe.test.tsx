import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { api, type AracBilgisi } from "../api/tauri";
import { tr } from "../i18n/tr";
import { ornekKatalog, ornekKayit, ornekSkill } from "../lib/ornekVeri";
import { baslangicDurumu, useDepo } from "../state/depo";
import { PaylasilanListe } from "./PaylasilanListe";

vi.mock("../api/tauri", async (asil) => {
  const gercek = await asil<typeof import("../api/tauri")>();
  return { ...gercek, api: { ...gercek.api, skillKur: vi.fn() } };
});

const skillKur = vi.mocked(api.skillKur);

const ARACLAR: AracBilgisi[] = [
  { ad: "Claude Code", hedef: "claude", bulundu: true, skill_klasoru: "C:\\kok\\.claude\\skills", not: null },
  { ad: "Antigravity", hedef: "antigravity", bulundu: true, skill_klasoru: "C:\\kok\\.gemini\\skills", not: null },
];

const PDF = ornekSkill({ id: "pdf", ad: "PDF Ustası" });
const DOCX = ornekSkill({ id: "docx", ad: "Word Yazarı" });
const XLSX = ornekSkill({ id: "xlsx", ad: "Excel Sihirbazı" });
const BOZUK = ornekSkill({
  id: "bozuk",
  ad: "Yalnız Antigravity",
  uyumluluk: { claude: { durum: "calismaz", sahibiDenedi: true }, antigravity: { durum: "calisir", sahibiDenedi: true } },
});
const DOLU = ornekSkill({ id: "dolu", ad: "Dolu Klasör" });

beforeEach(() => {
  skillKur.mockReset();
  skillKur.mockImplementation((h, s) =>
    s.id === "dolu" ? Promise.reject({ tur: "HedefDolu", mesaj: "var" }) : Promise.resolve(ornekKayit({ skill_id: s.id, hedef: h, sha: s.kaynak.sha })),
  );
  useDepo.setState({
    ...baslangicDurumu(),
    ekran: { ad: "liste", liste: { ad: "", idler: [] } },
    katalog: ornekKatalog([PDF, DOCX, XLSX, BOZUK, DOLU]),
    araclar: ARACLAR,
    hedef: "claude",
    kayitlar: [ornekKayit({ skill_id: "docx", hedef: "claude" })],
  });
});

afterEach(cleanup);

describe("PaylasilanListe", () => {
  it("PaylasilanListe_hepsini_kur_atlananlari_yazar", async () => {
    render(<PaylasilanListe liste={{ ad: "Ofis <b>listem</b>", idler: ["pdf", "docx", "yok-boyle", "bozuk", "xlsx", "dolu"] }} />);

    // Ad yalnız metin olarak görünür.
    expect(screen.getByRole("heading", { name: "Ofis <b>listem</b>" })).toBeTruthy();
    expect(screen.getByText("yok-boyle").closest(".satir")?.textContent).toContain(tr.paylasim.katalogdaYok);
    expect(skillKur).not.toHaveBeenCalled();

    // Kurulacaklar: pdf, xlsx, dolu (docx kurulu, bozuk çalışmaz).
    fireEvent.click(screen.getByRole("button", { name: tr.paylasim.hepsiniKur(3) }));
    expect(skillKur).not.toHaveBeenCalled(); // önce onay
    const kutu = screen.getByRole("dialog");
    fireEvent.click(within(kutu).getByRole("button", { name: tr.paylasim.hepsiniKur(3) }));

    await waitFor(() => expect(screen.getByRole("status").textContent).toBe(tr.paylasim.ozet(2, 4)));
    expect(skillKur.mock.calls.map((c) => [c[0], c[1].id, c[2]])).toEqual([
      ["claude", "pdf", false],
      ["claude", "xlsx", false],
      ["claude", "dolu", false],
    ]);
    const satir = (ad: string) => screen.getByText(ad, { selector: ".satir-ad" }).closest(".satir")!.textContent;
    expect(satir("Word Yazarı")).toContain(tr.paylasim.zatenKurulu);
    expect(satir("Yalnız Antigravity")).toContain(tr.paylasim.calismazAtlandi("Claude Code"));
    expect(satir("Dolu Klasör")).toContain(tr.paylasim.klasorDoluAtlandi);
    expect(satir("PDF Ustası")).toContain(tr.paylasim.kuruldu);
    expect(useDepo.getState().kayitlar.map((k) => k.skill_id).sort()).toEqual(["docx", "pdf", "xlsx"]);
  });

  it("PaylasilanListe_sohbet_hedefinde_rehber", () => {
    useDepo.setState({ hedef: "claude-sohbet" });
    render(<PaylasilanListe liste={{ ad: "", idler: ["pdf"] }} />);
    expect(screen.getByRole("heading", { name: tr.paylasim.varsayilanAd })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Hepsini kur/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: tr.paylasim.rehber }));
    expect(useDepo.getState().ekran).toEqual({ ad: "rehber", id: "pdf" });
  });
});
