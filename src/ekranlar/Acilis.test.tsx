import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { api, type Ayarlar } from "../api/tauri";
import { tr } from "../i18n/tr";
import { ornekKatalog, ornekSkill } from "../lib/ornekVeri";
import { baslangicDurumu, useDepo } from "../state/depo";
import { Acilis } from "./Acilis";

vi.mock("../api/tauri", async (asil) => {
  const gercek = await asil<typeof import("../api/tauri")>();
  return {
    ...gercek,
    api: {
      ...gercek.api,
      araclariBul: vi.fn(),
      ayarlariAl: vi.fn(),
      kayitlariAl: vi.fn(),
      katalogYukle: vi.fn(),
    },
  };
});

const m = vi.mocked(api);
const KATALOG_JSON = JSON.stringify(ornekKatalog([ornekSkill()]));
const ayarlar = (degisen: Partial<Ayarlar> = {}): Ayarlar => ({
  secili_hedefler: ["claude"],
  ozel_yollar: {},
  hepsine_kur: false,
  ilk_acilis_bitti: true,
  ...degisen,
});

beforeEach(() => {
  m.araclariBul.mockReset();
  m.ayarlariAl.mockReset();
  m.kayitlariAl.mockReset();
  m.katalogYukle.mockReset();
  m.araclariBul.mockResolvedValue([{ ad: "Claude Code", hedef: "claude", bulundu: true, skill_klasoru: "C:/x", not: null }]);
  m.ayarlariAl.mockResolvedValue(ayarlar());
  m.kayitlariAl.mockResolvedValue([]);
  useDepo.setState(baslangicDurumu());
});

afterEach(() => {
  cleanup();
});

describe("Acilis", () => {
  it("acilis_katalog_yok_hata_ekrani", async () => {
    m.katalogYukle.mockRejectedValueOnce({ tur: "Ag", mesaj: "İnternet…" });
    m.katalogYukle.mockResolvedValueOnce({ json: KATALOG_JSON, onbellekten: false, uyari: null });
    render(<Acilis enAzSure={0} />);

    const dugme = await screen.findByRole("button", { name: tr.dugmeler.tekrarDene });
    expect(m.katalogYukle).toHaveBeenCalledTimes(1);
    expect(useDepo.getState().ekran.ad).toBe("acilis");

    fireEvent.click(dugme);
    await waitFor(() => {
      expect(m.katalogYukle).toHaveBeenCalledTimes(2);
    });
    await waitFor(() => {
      expect(useDepo.getState().ekran.ad).toBe("kesfet");
    });
  });

  it("acilis_onbellekten_cevrimdisi", async () => {
    m.katalogYukle.mockResolvedValue({ json: KATALOG_JSON, onbellekten: true, uyari: null });
    render(<Acilis enAzSure={0} />);
    await waitFor(() => {
      expect(useDepo.getState().cevrimdisi).toBeTruthy();
    });
    expect(useDepo.getState().katalog?.skills).toHaveLength(1);
  });

  it("acilis_ilk_acilis_arac_secimine_gider", async () => {
    m.ayarlariAl.mockResolvedValue(ayarlar({ ilk_acilis_bitti: false, secili_hedefler: [] }));
    m.katalogYukle.mockResolvedValue({ json: KATALOG_JSON, onbellekten: false, uyari: null });
    render(<Acilis enAzSure={0} />);
    await waitFor(() => {
      expect(useDepo.getState().ekran.ad).toBe("arac-secimi");
    });
    expect(useDepo.getState().cevrimdisi).toBeUndefined();
    expect(useDepo.getState().araclar).toHaveLength(1);
  });
});
