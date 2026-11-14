import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { api } from "../api/tauri";
import App from "../App";
import { tr } from "../i18n/tr";
import { ornekKatalog, ornekKayit, ornekSkill, SHA_A } from "../lib/ornekVeri";
import { baslangicDurumu, useDepo } from "../state/depo";

vi.mock("../api/tauri", async (asil) => {
  const gercek = await asil<typeof import("../api/tauri")>();
  return {
    ...gercek,
    api: {
      ...gercek.api,
      rehberZip: vi.fn(),
      rehberliOnayla: vi.fn(),
      klasordeGoster: vi.fn(),
    },
  };
});

vi.mock("@tauri-apps/plugin-opener", () => ({ openUrl: vi.fn() }));

const rehberZip = vi.mocked(api.rehberZip);
const rehberliOnayla = vi.mocked(api.rehberliOnayla);
const klasordeGoster = vi.mocked(api.klasordeGoster);

const PDF = ornekSkill({ id: "pdf", ad: "PDF Ustası" });
const ZIP = "C:\\Users\\Ayşe Çolak\\AppData\\Roaming\\io.github.csynemes1s.skilllb\\zip\\pdf.zip";

beforeEach(() => {
  rehberZip.mockReset();
  rehberliOnayla.mockReset();
  klasordeGoster.mockReset();
  vi.mocked(openUrl).mockReset();
  rehberZip.mockResolvedValue(ZIP);
  rehberliOnayla.mockResolvedValue(ornekKayit({ skill_id: "pdf", hedef: "claude-sohbet", durum: "rehberli" }));
  klasordeGoster.mockResolvedValue(undefined);
  useDepo.setState({
    ...baslangicDurumu(),
    ekran: { ad: "rehber", id: "pdf" },
    gecmis: [{ ad: "skill", id: "pdf" }],
    katalog: ornekKatalog([PDF]),
    hedef: "claude-sohbet",
  });
});

afterEach(() => {
  cleanup();
});

describe("DesktopRehberi", () => {
  it("rehber_zip_ve_onay", async () => {
    render(<App />);
    expect(rehberZip).toHaveBeenCalledTimes(1);
    expect(rehberZip).toHaveBeenCalledWith(PDF);
    await screen.findByText(tr.rehber.zipHazir("pdf.zip"));

    fireEvent.click(screen.getByRole("button", { name: tr.rehber.klasoruAc }));
    expect(klasordeGoster).toHaveBeenCalledWith(ZIP);

    fireEvent.click(screen.getByRole("button", { name: tr.rehber.yukledim }));
    expect(rehberliOnayla).toHaveBeenCalledWith("pdf", SHA_A);
    await waitFor(() => expect(useDepo.getState().ekran).toEqual({ ad: "skill", id: "pdf" }));
    expect(useDepo.getState().kayitlar.some((k) => k.skill_id === "pdf" && k.durum === "rehberli")).toBe(true);
  });

  it("rehber_desktop_ac_hatasi_yok_sayilir", async () => {
    vi.mocked(openUrl).mockRejectedValue(new Error("şema yok"));
    render(<App />);
    await screen.findByText(tr.rehber.zipHazir("pdf.zip"));
    fireEvent.click(screen.getByRole("button", { name: tr.rehber.desktopuAc }));
    expect(openUrl).toHaveBeenCalledWith("claude://");
    await Promise.resolve();
    expect(useDepo.getState().bildirim).toBeUndefined();
  });

  it("rehber_zip_hatasi_tekrar_dene", async () => {
    rehberZip.mockRejectedValueOnce({ tur: "Ag", mesaj: "İnternete bağlanılamadı. Bağlantını kontrol edip tekrar dene." });
    render(<App />);
    await screen.findByText("İnternete bağlanılamadı. Bağlantını kontrol edip tekrar dene.");
    expect((screen.getByRole("button", { name: tr.rehber.yukledim }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: tr.dugmeler.tekrarDene }));
    await screen.findByText(tr.rehber.zipHazir("pdf.zip"));
    expect(rehberZip).toHaveBeenCalledTimes(2);
  });

  it("rehber_ekran_gorselleri", async () => {
    render(<App />);
    await screen.findByText(tr.rehber.zipHazir("pdf.zip"));
    const srcler = Array.from(document.querySelectorAll(".rehber img")).map((i) => i.getAttribute("src"));
    expect(srcler).toEqual(["/rehber/adim-1.svg", "/rehber/adim-2.svg", "/rehber/adim-3.svg"]);
  });
  it("rehber_zip_yolu_gorunur_ve_cift_tiklama_onaylamaz", async () => {
    render(<App />);
    await screen.findByText(ZIP);
    fireEvent.click(screen.getByRole("button", { name: tr.rehber.yukledim }), { detail: 2 });
    await new Promise((r) => setTimeout(r, 0));
    expect(rehberliOnayla).not.toHaveBeenCalled();
  });
});
