import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { api } from "../api/tauri";
import { tr } from "../i18n/tr";
import { ornekKayit, ornekSkill, SHA_B } from "../lib/ornekVeri";
import { baslangicDurumu, useDepo } from "../state/depo";
import { SkillKarti } from "./SkillKarti";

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

const CLAUDE_BULUNDU = [{ ad: "Claude Code", hedef: "claude" as const, bulundu: true, skill_klasoru: "C:\\x\\skills", not: null }];

beforeEach(() => {
  skillKur.mockReset();
  useDepo.setState({ ...baslangicDurumu(), araclar: CLAUDE_BULUNDU, hedef: "claude" });
});

afterEach(() => {
  cleanup();
});

describe("SkillKarti", () => {
  it("kart_kur_dugmesi", () => {
    render(<SkillKarti skill={ornekSkill()} />);
    expect(screen.getByRole("button", { name: tr.dugmeler.kur })).toBeTruthy();
  });

  it("kart_kurulu", () => {
    useDepo.setState({ kayitlar: [ornekKayit()] });
    render(<SkillKarti skill={ornekSkill()} />);
    expect(screen.getByRole("button", { name: tr.dugmeler.kurulu })).toBeTruthy();
  });

  it("kart_guncelle", () => {
    useDepo.setState({ kayitlar: [ornekKayit({ sha: SHA_B })] });
    render(<SkillKarti skill={ornekSkill()} />);
    expect(screen.getByRole("button", { name: tr.dugmeler.guncelle })).toBeTruthy();
  });

  it("kart_calismaz_pasif", () => {
    useDepo.setState({ hedef: "antigravity" });
    const s = ornekSkill({
      uyumluluk: {
        claude: { durum: "calisir", sahibiDenedi: true },
        antigravity: { durum: "calismaz", neden: "Python gerekir", sahibiDenedi: true },
      },
    });
    render(<SkillKarti skill={s} />);
    const d = screen.getByRole("button", { name: tr.dugmeler.kur }) as HTMLButtonElement;
    expect(d.disabled).toBe(true);
    expect(d.title).toContain("Python gerekir");
  });

  it("kart_hedef_dolu_onay_ister", async () => {
    const s = ornekSkill();
    skillKur.mockRejectedValueOnce({ tur: "HedefDolu", mesaj: "Klasör var" });
    skillKur.mockResolvedValueOnce(ornekKayit());
    render(<SkillKarti skill={s} />);

    fireEvent.click(screen.getByRole("button", { name: tr.dugmeler.kur }));
    const onay = await screen.findByRole("dialog");
    expect(onay.textContent).toContain(tr.kurulum.hedefDoluOnay);

    fireEvent.click(screen.getByRole("button", { name: tr.kurulum.uzerineYaz }));
    await waitFor(() => {
      expect(skillKur).toHaveBeenCalledTimes(2);
    });
    expect(skillKur.mock.calls[0]).toEqual(["claude", s, false]);
    expect(skillKur.mock.calls[1]).toEqual(["claude", s, true]);
    await waitFor(() => {
      expect(screen.getByRole("button", { name: tr.dugmeler.kurulu })).toBeTruthy();
    });
  });
  it("kart_cift_tiklamanin_ikincisi_kurmaz", async () => {
    // Keşfet'teki "Detay" ile skill sayfasındaki büyük "Kur" aynı yerde. Detay'a çift tıklamanın ikinci
    // tıklaması yeni açılan Kur'a düşüp istemeden kuruyordu.
    render(<SkillKarti skill={ornekSkill()} />);
    fireEvent.click(screen.getByRole("button", { name: tr.dugmeler.kur }), { detail: 2 });
    await new Promise((r) => setTimeout(r, 0));
    expect(skillKur).not.toHaveBeenCalled();
  });

  it("kart_onay_kutusunda_cift_tiklama_onaylamaz", async () => {
    // Kur'a çift tıklanınca ikinci tıklama, ilk tıklamanın açtığı onay kutusunun "Üzerine yaz"ına düşmesin.
    skillKur.mockRejectedValueOnce({ tur: "HedefDolu", mesaj: "Klasör var" });
    render(<SkillKarti skill={ornekSkill()} />);
    fireEvent.click(screen.getByRole("button", { name: tr.dugmeler.kur }));
    await screen.findByRole("dialog");
    fireEvent.click(screen.getByRole("button", { name: tr.kurulum.uzerineYaz }), { detail: 2 });
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(skillKur).toHaveBeenCalledTimes(1);
  });

  it("kart_klavye_ve_odak_geri_donusu_kurmaz", async () => {
    // Onay kutusu odağı Vazgeç'e verir; Enter (ya da basılı kalan Enter) vazgeçer. Kapanınca odak Kur'a
    // dönse de ardından gelen Enter yalnız yeni bir onay kutusu açar, üzerine yazmaz.
    skillKur.mockRejectedValue({ tur: "HedefDolu", mesaj: "Klasör var" });
    render(<SkillKarti skill={ornekSkill()} />);
    fireEvent.click(screen.getByRole("button", { name: tr.dugmeler.kur }));
    await screen.findByRole("dialog");
    expect(document.activeElement?.textContent).toBe(tr.dugmeler.iptal);
    fireEvent.keyDown(window, { key: "Enter" });
    fireEvent.click(document.activeElement as HTMLElement); // Enter'ın odaklı düğmede ürettiği tıklama
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    fireEvent.click(screen.getByRole("button", { name: tr.dugmeler.kur }), { detail: 0 });
    await screen.findByRole("dialog");
    expect(document.activeElement?.textContent).toBe(tr.dugmeler.iptal);
    expect(skillKur.mock.calls.every((c) => c[2] === false)).toBe(true);
  });

  it("kart_govdesine_tiklama_ve_enter_kurmaz", async () => {
    render(<SkillKarti skill={ornekSkill()} />);
    const ac = document.querySelector(".kart-ac") as HTMLElement;
    fireEvent.click(ac);
    fireEvent.keyDown(ac, { key: "Enter" });
    fireEvent.click(document.querySelector(".kart-meta") as HTMLElement);
    await new Promise((r) => setTimeout(r, 0));
    expect(skillKur).not.toHaveBeenCalled();
    expect(useDepo.getState().ekran).toEqual({ ad: "skill", id: ornekSkill().id });
  });

  it("kart_hepsine_kur_sirayla", async () => {
    const s = ornekSkill({
      uyumluluk: {
        claude: { durum: "calisir", sahibiDenedi: true },
        antigravity: { durum: "calisir", sahibiDenedi: true },
      },
    });
    useDepo.setState({
      araclar: [...CLAUDE_BULUNDU, { ad: "Antigravity", hedef: "antigravity", bulundu: true, skill_klasoru: "C:/y/skills", not: null }],
      ayarlar: { secili_hedefler: ["claude", "antigravity"], ozel_yollar: {}, hepsine_kur: true, ilk_acilis_bitti: true },
    });
    skillKur.mockRejectedValueOnce({ tur: "Io", mesaj: "Disk dolu." });
    skillKur.mockResolvedValueOnce(ornekKayit({ hedef: "antigravity" }));
    render(<SkillKarti skill={s} />);

    fireEvent.click(screen.getByRole("button", { name: tr.dugmeler.kur }));
    await waitFor(() => {
      expect(skillKur).toHaveBeenCalledTimes(2);
    });
    expect(skillKur.mock.calls.map((c) => c[0])).toEqual(["claude", "antigravity"]);
    await waitFor(() => {
      expect(useDepo.getState().bildirim?.metin).toContain(tr.kurulum.kismenKuruldu("Antigravity", "Claude Code"));
    });
  });
  it("kart tıklaması ve klavyeyle açılan düğme skill sayfasına gider", () => {
    useDepo.setState({ ekran: { ad: "kesfet" } });
    render(<SkillKarti skill={ornekSkill()} />);
    const ac = screen.getByRole("button", { name: /PDF Ustası/ });
    expect(ac.tagName).toBe("BUTTON");
    fireEvent.click(ac);
    expect(useDepo.getState().ekran).toEqual({ ad: "skill", id: "pdf-ustasi" });
  });

  it("pasif düğmeye (✓ Kurulu) tıklamak skill sayfasını açmaz", () => {
    useDepo.setState({ ekran: { ad: "kesfet" }, kayitlar: [ornekKayit()] });
    render(<SkillKarti skill={ornekSkill()} />);
    const d = screen.getByRole("button", { name: tr.dugmeler.kurulu }) as HTMLButtonElement;
    expect(d.disabled).toBe(true);
    fireEvent.click(d);
    expect(useDepo.getState().ekran).toEqual({ ad: "kesfet" });
  });

  it("çift tıklama tek kurulum başlatır ve kurulum sırasında gezinme olmaz", async () => {
    useDepo.setState({ ekran: { ad: "kesfet" } });
    let bitir: (k: ReturnType<typeof ornekKayit>) => void = () => {};
    skillKur.mockImplementationOnce(() => new Promise((r) => (bitir = r)));
    const s = ornekSkill({
      uyumluluk: { claude: { durum: "calisir", sahibiDenedi: true }, antigravity: { durum: "calisir", sahibiDenedi: true } },
    });
    render(<SkillKarti skill={s} />);
    const d = screen.getByRole("button", { name: tr.dugmeler.kur }) as HTMLButtonElement;
    fireEvent.click(d);
    const mesgul = await screen.findByRole("button", { name: tr.dugmeler.kuruluyor });
    expect((mesgul as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(mesgul);
    expect(skillKur).toHaveBeenCalledTimes(1);
    expect(useDepo.getState().ekran).toEqual({ ad: "kesfet" });
    bitir(ornekKayit());
    await screen.findByRole("button", { name: tr.dugmeler.kurulu });
  });

  it("onay penceresi: odak Vazgeç'te, Esc vazgeçer, dışarıda yalnız basmak kapatmaz, kart sayfası açılmaz", async () => {
    useDepo.setState({ ekran: { ad: "kesfet" }, hedef: "antigravity", araclar: [{ ad: "Antigravity", hedef: "antigravity" as const, bulundu: true, skill_klasoru: "C:/y/skills", not: null }] });
    render(<SkillKarti skill={ornekSkill()} />);
    fireEvent.click(screen.getByRole("button", { name: tr.dugmeler.kur }));
    const onay = await screen.findByRole("dialog");
    expect(onay.textContent).toContain(tr.uyum.bilinmiyorUyari("Antigravity"));
    expect(document.activeElement?.textContent).toBe(tr.dugmeler.iptal);

    const perde = onay.parentElement!;
    fireEvent.mouseDown(perde);
    expect(screen.queryByRole("dialog")).toBeTruthy();

    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(skillKur).not.toHaveBeenCalled();
    expect(useDepo.getState().ekran).toEqual({ ad: "kesfet" });
  });

  it("onay penceresindeki tıklama karta kabarıp gezinmez", async () => {
    useDepo.setState({ ekran: { ad: "kesfet" }, hedef: "antigravity", araclar: [{ ad: "Antigravity", hedef: "antigravity" as const, bulundu: true, skill_klasoru: "C:/y/skills", not: null }] });
    skillKur.mockResolvedValueOnce(ornekKayit({ hedef: "antigravity" }));
    render(<SkillKarti skill={ornekSkill()} />);
    fireEvent.click(screen.getByRole("button", { name: tr.dugmeler.kur }));
    await screen.findByRole("dialog");
    fireEvent.click(screen.getByRole("button", { name: tr.kurulum.yineDeKur }));
    await waitFor(() => expect(skillKur).toHaveBeenCalledTimes(1));
    expect(useDepo.getState().ekran).toEqual({ ad: "kesfet" });
  });

  it("seçili hedef bulunamadıysa kurmaz, araç seçimine götürür", () => {
    useDepo.setState({ ekran: { ad: "kesfet" }, araclar: [] });
    render(<SkillKarti skill={ornekSkill()} />);
    const d = screen.getByRole("button", { name: tr.dugmeler.aracSec }) as HTMLButtonElement;
    expect(d.title).toBe(tr.kurulum.hedefBulunamadi("Claude Code"));
    fireEvent.click(d);
    expect(skillKur).not.toHaveBeenCalled();
    expect(useDepo.getState().ekran).toEqual({ ad: "arac-secimi" });
  });

  it("Claude hedefinde antigravity'si bilinmeyen skill 'Yalnızca Claude' göstermez", () => {
    render(<SkillKarti skill={ornekSkill()} />);
    expect(screen.queryByText(tr.uyum.yalnizClaude)).toBeNull();
    expect(screen.getByText("Claude ✓ · Antigravity ?")).toBeTruthy();
  });
});
