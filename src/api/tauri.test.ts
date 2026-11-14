import { beforeEach, describe, expect, it, vi } from "vitest";

const invoke = vi.fn();
vi.mock("@tauri-apps/api/core", () => ({ invoke: (...a: unknown[]) => invoke(...a) }));

import { ornekSkill } from "../lib/ornekVeri";
import { api, kurIstegi } from "./tauri";

beforeEach(() => {
  invoke.mockReset();
});

describe("api", () => {
  it("skillKur KurIstegi'ni skill'den kurar, snake_case anahtarlar gönderir", async () => {
    invoke.mockResolvedValue({ skill_id: "pdf-ustasi" });
    const s = ornekSkill();
    await api.skillKur("claude", s);
    expect(invoke).toHaveBeenCalledWith("skill_kur", {
      hedef: "claude",
      istek: {
        skill_id: "pdf-ustasi",
        repo: "anthropics/skills",
        sha: s.kaynak.sha,
        yol: "skills/pdf-ustasi",
        dosyalar: ["SKILL.md", "scripts/extract.py"],
        uzerine_yaz: false,
      },
    });
    await api.skillKur("antigravity", s, true);
    expect(invoke).toHaveBeenLastCalledWith("skill_kur", { hedef: "antigravity", istek: { ...kurIstegi(s), uzerine_yaz: true } });
  });

  it("komut adları ve argümanlar", async () => {
    invoke.mockResolvedValue(undefined);
    const s = ornekSkill();
    await api.skillKaldir("claude", "pdf-ustasi");
    expect(invoke).toHaveBeenLastCalledWith("skill_kaldir", { hedef: "claude", skill_id: "pdf-ustasi" });
    await api.skillKapat("claude", "pdf-ustasi");
    expect(invoke).toHaveBeenLastCalledWith("skill_kapat", { hedef: "claude", skill_id: "pdf-ustasi" });
    await api.skillAc("antigravity", "pdf-ustasi");
    expect(invoke).toHaveBeenLastCalledWith("skill_ac", { hedef: "antigravity", skill_id: "pdf-ustasi" });
    await api.rehberZip(s);
    expect(invoke).toHaveBeenLastCalledWith("rehber_zip", { istek: kurIstegi(s) });
    await api.rehberliOnayla("pdf-ustasi", s.kaynak.sha);
    expect(invoke).toHaveBeenLastCalledWith("rehberli_onayla", { skill_id: "pdf-ustasi", sha: s.kaynak.sha });
    await api.rehberliKaldir("pdf-ustasi");
    expect(invoke).toHaveBeenLastCalledWith("rehberli_kaldir", { skill_id: "pdf-ustasi" });
    await api.elleEklenenler("claude");
    expect(invoke).toHaveBeenLastCalledWith("elle_eklenenler", { hedef: "claude" });
    await api.klasorUyarisi("C:\\x");
    expect(invoke).toHaveBeenLastCalledWith("klasor_uyarisi", { yol: "C:\\x" });
    await api.klasordeGoster("C:\\x");
    expect(invoke).toHaveBeenLastCalledWith("klasorde_goster", { yol: "C:\\x" });
    await api.yedekKlasorunuAc();
    expect(invoke).toHaveBeenLastCalledWith("yedek_klasorunu_ac", undefined);
    const ayarlar = { secili_hedefler: ["claude" as const], ozel_yollar: {}, hepsine_kur: false, ilk_acilis_bitti: true };
    await api.ayarlariKaydet(ayarlar);
    expect(invoke).toHaveBeenLastCalledWith("ayarlari_kaydet", { ayarlar });
    for (const [m, k] of [["araclariBul", "araclari_bul"], ["katalogYukle", "katalog_yukle"], ["ayarlariAl", "ayarlari_al"], ["kayitlariAl", "kayitlari_al"]] as const) {
      await api[m]();
      expect(invoke).toHaveBeenLastCalledWith(k, undefined);
    }
  });

  it("hata nesnesi HataYaniti olarak fırlatılır", async () => {
    invoke.mockRejectedValue({ tur: "HedefDolu", mesaj: "Bu adda bir klasör zaten var" });
    await expect(api.skillKur("claude", ornekSkill())).rejects.toEqual({ tur: "HedefDolu", mesaj: "Bu adda bir klasör zaten var" });
  });

  it("metin hatası Bilinmiyor türüne çevrilir", async () => {
    invoke.mockRejectedValue("command not found");
    await expect(api.araclariBul()).rejects.toEqual({ tur: "Bilinmiyor", mesaj: "command not found" });
    invoke.mockRejectedValue(new Error("patladı"));
    await expect(api.araclariBul()).rejects.toEqual({ tur: "Bilinmiyor", mesaj: "patladı" });
  });
});
