import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { api, type AracBilgisi, type ElleEklenmis, type Hedef } from "../api/tauri";
import { tr } from "../i18n/tr";
import { ornekKatalog, ornekKayit, ornekSkill, SHA_A, SHA_B } from "../lib/ornekVeri";
import { baslangicDurumu, useDepo } from "../state/depo";
import { Kurulu } from "./Kurulu";

vi.mock("../api/tauri", async (asil) => {
  const gercek = await asil<typeof import("../api/tauri")>();
  return {
    ...gercek,
    api: {
      ...gercek.api,
      skillKur: vi.fn(),
      skillKaldir: vi.fn(),
      skillKapat: vi.fn(),
      skillAc: vi.fn(),
      elleEklenenler: vi.fn(),
      rehberliKaldir: vi.fn(),
      klasordeGoster: vi.fn(),
      yedekKlasorunuAc: vi.fn(),
      araclariBul: vi.fn(),
      kayitlariAl: vi.fn(),
    },
  };
});

const m = {
  skillKur: vi.mocked(api.skillKur),
  skillKaldir: vi.mocked(api.skillKaldir),
  skillKapat: vi.mocked(api.skillKapat),
  skillAc: vi.mocked(api.skillAc),
  elleEklenenler: vi.mocked(api.elleEklenenler),
  rehberliKaldir: vi.mocked(api.rehberliKaldir),
  klasordeGoster: vi.mocked(api.klasordeGoster),
  yedekKlasorunuAc: vi.mocked(api.yedekKlasorunuAc),
  araclariBul: vi.mocked(api.araclariBul),
  kayitlariAl: vi.mocked(api.kayitlariAl),
};

const ARACLAR: AracBilgisi[] = [
  { ad: "Claude Code", hedef: "claude", bulundu: true, skill_klasoru: "C:\\Users\\Ayşe Çolak\\.claude\\skills", not: null },
  { ad: "Claude Desktop (sohbet)", hedef: "claude-sohbet", bulundu: true, skill_klasoru: null, not: null },
  { ad: "Antigravity", hedef: "antigravity", bulundu: true, skill_klasoru: "C:\\Users\\Ayşe Çolak\\.gemini\\skills", not: null },
];

const PDF = ornekSkill({ id: "pdf", ad: "PDF Ustası", kaynak: { ...ornekSkill().kaynak, sha: SHA_B } });
const EXCEL = ornekSkill({ id: "excel", ad: "Excel Sihirbazı", kaynak: { ...ornekSkill().kaynak, sha: SHA_B } });

function baslat(kayitlar = useDepo.getState().kayitlar, elle: Partial<Record<Hedef, ElleEklenmis[]>> = {}) {
  m.elleEklenenler.mockImplementation((h: Hedef) => Promise.resolve(elle[h] ?? []));
  useDepo.setState({ kayitlar });
  return render(<Kurulu />);
}

/** Skill adını taşıyan satır. */
async function satir(ad: string) {
  const b = await screen.findByText(ad, { selector: ".satir-ad" });
  return b.closest(".satir") as HTMLElement;
}

beforeEach(() => {
  for (const f of Object.values(m)) f.mockReset();
  m.skillKaldir.mockResolvedValue(undefined);
  m.skillKapat.mockResolvedValue(undefined);
  m.skillAc.mockResolvedValue(undefined);
  m.rehberliKaldir.mockResolvedValue(undefined);
  m.klasordeGoster.mockResolvedValue(undefined);
  m.yedekKlasorunuAc.mockResolvedValue(undefined);
  m.araclariBul.mockResolvedValue(ARACLAR);
  m.kayitlariAl.mockImplementation(() => Promise.resolve(useDepo.getState().kayitlar));
  m.skillKur.mockImplementation((h, s) => Promise.resolve(ornekKayit({ skill_id: s.id, hedef: h, sha: s.kaynak.sha })));
  useDepo.setState({
    ...baslangicDurumu(),
    ekran: { ad: "kurulu" },
    katalog: ornekKatalog([PDF, EXCEL]),
    araclar: ARACLAR,
    ayarlar: { secili_hedefler: ["claude", "antigravity"], ozel_yollar: {}, hepsine_kur: false, ilk_acilis_bitti: true },
    hedef: "claude",
  });
});

afterEach(() => {
  cleanup();
});

describe("Kurulu", () => {
  it("kurulu_tumunu_guncelle_rehberliyi_atlar", async () => {
    baslat([
      ornekKayit({ skill_id: "pdf", hedef: "claude", sha: SHA_A }),
      ornekKayit({ skill_id: "excel", hedef: "claude-sohbet", sha: SHA_A, durum: "rehberli" }),
    ]);
    expect(screen.getByText(tr.kurulu.rehberliAtlandi(1))).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: tr.kurulu.tumunuGuncelle(1) }));
    await waitFor(() => expect(m.skillKur).toHaveBeenCalledTimes(1));
    expect(m.skillKur).toHaveBeenCalledWith("claude", PDF, false);
    await waitFor(() => expect(useDepo.getState().bildirim?.tur).toBe("basari"));
    expect(screen.getByText(tr.kurulu.rehberliAtlandi(1))).toBeTruthy();
  });

  it("kurulu_kaldir_onay_ister", async () => {
    baslat([ornekKayit({ skill_id: "pdf", hedef: "claude", sha: SHA_B })]);
    const s = await satir("PDF Ustası");
    fireEvent.click(within(s).getByRole("button", { name: tr.dugmeler.kaldir }));
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(m.skillKaldir).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: tr.dugmeler.iptal }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(m.skillKaldir).not.toHaveBeenCalled();

    fireEvent.click(within(s).getByRole("button", { name: tr.dugmeler.kaldir }));
    fireEvent.click(screen.getByRole("button", { name: tr.dugmeler.evetKaldir }));
    await waitFor(() => expect(m.skillKaldir).toHaveBeenCalledWith("claude", "pdf"));
  });

  it("kurulu_elle_eklenmis_listelenir", async () => {
    baslat([], { antigravity: [{ ad: "benim-skillim", yol: "C:\\Users\\Ayşe Çolak\\.gemini\\skills\\benim-skillim" }] });
    const s = await satir("benim-skillim");
    expect(m.elleEklenenler).toHaveBeenCalledWith("claude");
    expect(m.elleEklenenler).toHaveBeenCalledWith("antigravity");
    expect(m.elleEklenenler).not.toHaveBeenCalledWith("claude-sohbet");
    expect(within(s).getByText(tr.kurulu.elleEklenmis)).toBeTruthy();
    expect(within(s).getByText(new RegExp(tr.hedefAdlari.antigravity))).toBeTruthy();

    fireEvent.click(within(s).getByRole("button", { name: tr.dugmeler.klasoruAc }));
    expect(m.klasordeGoster).toHaveBeenCalledWith("C:\\Users\\Ayşe Çolak\\.gemini\\skills\\benim-skillim");

    fireEvent.click(within(s).getByRole("button", { name: tr.dugmeler.kaldir }));
    expect(screen.getByRole("dialog").textContent).toContain("yedeğe taşınır");
    fireEvent.click(screen.getByRole("button", { name: tr.dugmeler.evetKaldir }));
    await waitFor(() => expect(m.skillKaldir).toHaveBeenCalledWith("antigravity", "benim-skillim"));
  });

  it("kurulu_katalogda_olmayan", async () => {
    baslat([ornekKayit({ skill_id: "eski-skill", hedef: "claude" })]);
    const s = await satir("eski-skill");
    expect(within(s).getByText(tr.kurulu.katalogdanKaldirilmis)).toBeTruthy();
    const dugmeler = within(s).getAllByRole("button").map((b) => b.textContent);
    expect(dugmeler).toEqual([tr.dugmeler.kaldir]);
  });

  it("kurulu_klasor_bulunamadi", async () => {
    m.klasordeGoster.mockRejectedValue({ tur: "Io", mesaj: "C:\\x\\pdf bulunamadı" });
    baslat([ornekKayit({ skill_id: "pdf", hedef: "claude", sha: SHA_B })]);
    const s = await satir("PDF Ustası");
    fireEvent.click(within(s).getByRole("button", { name: tr.kurulu.klasoruAc }));
    expect(m.klasordeGoster).toHaveBeenCalledWith("C:\\Users\\Ayşe Çolak\\.claude\\skills\\pdf");
    await within(s).findByText(tr.kurulu.klasorBulunamadi);
    const dugmeler = within(s).getAllByRole("button").map((b) => b.textContent);
    expect(dugmeler).toEqual([tr.dugmeler.guncelle, tr.dugmeler.kaldir]);
    fireEvent.click(within(s).getByRole("button", { name: tr.dugmeler.guncelle }));
    await waitFor(() => expect(m.skillKur).toHaveBeenCalledWith("claude", PDF, false));
  });

  it("kurulu_klasor_bulunamadi_bastan_gosterilir", async () => {
    baslat([
      { ...ornekKayit({ skill_id: "pdf", hedef: "claude", sha: SHA_A }), klasor_var: false },
      { ...ornekKayit({ skill_id: "excel", hedef: "claude", sha: SHA_A }), klasor_var: true },
    ]);
    const pdf = await satir("PDF Ustası");
    expect(within(pdf).getByText(tr.kurulu.klasorBulunamadi)).toBeTruthy();
    expect(within(pdf).getAllByRole("button").map((b) => b.textContent)).toEqual([tr.dugmeler.guncelle, tr.dugmeler.kaldir]);
    const excel = await satir("Excel Sihirbazı");
    expect(within(excel).queryByText(tr.kurulu.klasorBulunamadi)).toBeNull();
  });

  it("kurulu_cift_tiklamanin_ikincisi_is_baslatmaz", async () => {
    baslat([ornekKayit({ skill_id: "pdf", hedef: "claude", sha: SHA_A }), ornekKayit({ skill_id: "excel", hedef: "claude", sha: SHA_B, durum: "kapali" })]);
    const pdf = await satir("PDF Ustası");
    fireEvent.click(within(pdf).getByRole("button", { name: tr.dugmeler.guncelle }), { detail: 2 });
    fireEvent.click(screen.getByRole("button", { name: tr.kurulu.tumunuGuncelle(1) }), { detail: 2 });
    const excel = await satir("Excel Sihirbazı");
    fireEvent.click(within(excel).getByRole("button", { name: tr.kurulu.etkinlestir }), { detail: 2 });
    await new Promise((r) => setTimeout(r, 0));
    expect(m.skillKur).not.toHaveBeenCalled();
    expect(m.skillAc).not.toHaveBeenCalled();
  });

  it("kurulu_siralama_ve_arama", async () => {
    const elle = { claude: ["zeta", "Alfa-elle", "çizim", "beta"].map((ad) => ({ ad, yol: `C:/k/${ad}` })) };
    baslat([ornekKayit({ skill_id: "excel", hedef: "claude", sha: SHA_B })], elle);
    await screen.findByText("zeta", { selector: ".satir-ad" });
    const adlar = () => Array.from(document.querySelectorAll(".satir-ad")).map((e) => e.textContent);
    expect(adlar()).toEqual(["Alfa-elle", "beta", "çizim", "Excel Sihirbazı", "zeta"]);
    fireEvent.change(screen.getByRole("searchbox", { name: tr.kurulu.araPlaceholder }), { target: { value: "ÇİZ" } });
    expect(adlar()).toEqual(["çizim"]);
  });

  it("kurulu_kaldir_onayi_klasoru_soyler", async () => {
    baslat([ornekKayit({ skill_id: "pdf", hedef: "claude", sha: SHA_B })], { claude: [{ ad: "benim", yol: "C:/k/benim" }] });
    const pdf = await satir("PDF Ustası");
    fireEvent.click(within(pdf).getByRole("button", { name: tr.dugmeler.kaldir }));
    expect((await screen.findByRole("dialog")).textContent).toContain(`${ARACLAR[0].skill_klasoru}\\pdf`);
    fireEvent.click(screen.getByRole("button", { name: tr.dugmeler.iptal }));
    const benim = await satir("benim");
    fireEvent.click(within(benim).getByRole("button", { name: tr.dugmeler.kaldir }));
    const d = await screen.findByRole("dialog");
    expect(d.textContent).toContain("C:/k/benim");
    expect(d.textContent).toContain("yedeğe taşınır");
  });

  it("kurulu_kapat_ve_etkinlestir", async () => {
    baslat([ornekKayit({ skill_id: "pdf", hedef: "claude", sha: SHA_B }), ornekKayit({ skill_id: "excel", hedef: "claude", sha: SHA_B, durum: "kapali" })]);
    const pdf = await satir("PDF Ustası");
    fireEvent.click(within(pdf).getByRole("button", { name: tr.dugmeler.kapat }));
    await waitFor(() => expect(m.skillKapat).toHaveBeenCalledWith("claude", "pdf"));

    const excel = await satir("Excel Sihirbazı");
    expect(within(excel).queryByRole("button", { name: tr.dugmeler.kapat })).toBeNull();
    fireEvent.click(within(excel).getByRole("button", { name: tr.kurulu.etkinlestir }));
    await waitFor(() => expect(m.skillAc).toHaveBeenCalledWith("claude", "excel"));
  });

  it("kurulu_rehberli_kaldir", async () => {
    baslat([ornekKayit({ skill_id: "excel", hedef: "claude-sohbet", sha: SHA_A, durum: "rehberli" })]);
    const s = await satir("Excel Sihirbazı");
    fireEvent.click(within(s).getByRole("button", { name: tr.dugmeler.guncelle }));
    expect(useDepo.getState().ekran).toEqual({ ad: "rehber", id: "excel" });

    fireEvent.click(within(s).getByRole("button", { name: tr.dugmeler.kaldir }));
    expect(screen.getByRole("dialog").textContent).toContain(tr.rehber.kaldirAdimlar[1]);
    expect(m.rehberliKaldir).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: tr.rehber.kaldirOnay }));
    await waitFor(() => expect(m.rehberliKaldir).toHaveBeenCalledWith("excel"));
  });

  it("kurulu_yedekleri_goster", () => {
    baslat([]);
    fireEvent.click(screen.getByRole("button", { name: tr.kurulu.yedekleriGoster }));
    expect(m.yedekKlasorunuAc).toHaveBeenCalled();
  });

  it("kurulu_hedef_basliklari", async () => {
    baslat([ornekKayit({ skill_id: "pdf", hedef: "claude", sha: SHA_B }), ornekKayit({ skill_id: "pdf", hedef: "antigravity", sha: SHA_B })]);
    expect(await screen.findByRole("heading", { name: new RegExp(tr.hedefAdlari.claude) })).toBeTruthy();
    expect(screen.getByRole("heading", { name: new RegExp(tr.hedefAdlari.antigravity) })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: new RegExp("sohbet") })).toBeNull();
  });

  it("kurulu_hepsine_kur_obur_hedefe", async () => {
    const pdf = ornekSkill({
      ...PDF,
      uyumluluk: { claude: { durum: "calisir", sahibiDenedi: true }, antigravity: { durum: "calisir", sahibiDenedi: true } },
    });
    useDepo.setState({
      katalog: ornekKatalog([pdf, EXCEL]),
      ayarlar: { secili_hedefler: ["claude", "antigravity"], ozel_yollar: {}, hepsine_kur: true, ilk_acilis_bitti: true },
    });
    baslat([ornekKayit({ skill_id: "pdf", hedef: "claude", sha: SHA_B })]);
    const s = await satir("PDF Ustası");
    fireEvent.click(within(s).getByRole("button", { name: tr.kurulu.deKur.antigravity }));
    await waitFor(() => expect(m.skillKur).toHaveBeenCalledWith("antigravity", pdf, false));
  });

  it("kurulu_filtre_elle", async () => {
    baslat([ornekKayit({ skill_id: "pdf", hedef: "claude", sha: SHA_B })], { claude: [{ ad: "benim-skillim", yol: "C:\\x\\benim-skillim" }] });
    await satir("benim-skillim");
    fireEvent.click(screen.getByRole("button", { name: tr.kurulu.filtreler.elle }));
    expect(screen.queryByText("PDF Ustası", { selector: ".satir-ad" })).toBeNull();
    expect(screen.getByText("benim-skillim", { selector: ".satir-ad" })).toBeTruthy();
  });

  it("kurulu_bos", async () => {
    baslat([]);
    expect(await screen.findByText(tr.kurulu.bos)).toBeTruthy();
  });
});

