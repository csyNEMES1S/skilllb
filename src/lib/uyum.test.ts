import { describe, expect, it } from "vitest";
import { tr } from "../i18n/tr";
import { ornekSkill } from "./ornekVeri";
import type { Uyum } from "../katalog/sema";
import { kullanimAdimlari, uyum, uyumRozeti } from "./uyum";

describe("uyum", () => {
  it("uyum_sohbet_claude_ile_ayni", () => {
    const s = ornekSkill({
      uyumluluk: {
        claude: { durum: "calismaz", neden: "betik çalıştırır", sahibiDenedi: true },
        antigravity: { durum: "calisir", sahibiDenedi: false },
      },
    });
    expect(uyum(s, "claude-sohbet")).toEqual(s.uyumluluk.claude);
    expect(uyum(s, "claude")).toEqual(s.uyumluluk.claude);
    expect(uyum(s, "antigravity")).toEqual(s.uyumluluk.antigravity);
  });
});

describe("kullanimAdimlari", () => {
  it("kullanimAdimlari_varsayilan", () => {
    const bos = ornekSkill({ nasilKullanilir: {} });
    expect(kullanimAdimlari(bos, "antigravity", tr)).toEqual(tr.varsayilanAdimlar.antigravity);
    const bosListe = ornekSkill({ nasilKullanilir: { antigravity: [] } });
    expect(kullanimAdimlari(bosListe, "antigravity", tr)).toEqual(tr.varsayilanAdimlar.antigravity);
  });

  it("kayıttaki adımlar varsa onlar döner", () => {
    const s = ornekSkill({ nasilKullanilir: { claude: ["Bir", "İki"] } });
    expect(kullanimAdimlari(s, "claude", tr)).toEqual(["Bir", "İki"]);
    expect(kullanimAdimlari(s, "antigravity", tr)).toEqual(tr.varsayilanAdimlar.antigravity);
  });

  it("claude-sohbet için rehberli varsayılan adımlar döner", () => {
    const s = ornekSkill({ nasilKullanilir: { claude: ["Bir"] } });
    expect(kullanimAdimlari(s, "claude-sohbet", tr)).toEqual(tr.varsayilanAdimlar["claude-sohbet"]);
  });
});

describe("uyumRozeti", () => {
  const ile = (claude: Uyum["durum"], antigravity: Uyum["durum"]) =>
    ornekSkill({
      uyumluluk: {
        claude: { durum: claude, sahibiDenedi: false, ...(claude === "calismaz" ? { neden: "betik" } : {}) },
        antigravity: { durum: antigravity, sahibiDenedi: false, ...(antigravity === "calismaz" ? { neden: "Python gerekir" } : {}) },
      },
    });

  it("antigravity bilinmiyorken 'Yalnızca Claude' demez", () => {
    const s = ile("calisir", "bilinmiyor");
    for (const h of ["claude", "claude-sohbet", "antigravity"] as const) {
      expect(uyumRozeti(s, h, tr).metin).not.toBe(tr.uyum.yalnizClaude);
    }
    expect(uyumRozeti(s, "claude", tr)).toMatchObject({ metin: "Claude ✓ · Antigravity ?", renk: "mavi" });
    expect(uyumRozeti(s, "antigravity", tr)).toMatchObject({ metin: "Claude ✓ · Antigravity ?", renk: "soluk" });
  });

  it("yalnız öbür araç kesin çalışmazsa 'Yalnızca …' der", () => {
    expect(uyumRozeti(ile("calisir", "calismaz"), "claude", tr).metin).toBe(tr.uyum.yalnizClaude);
    expect(uyumRozeti(ile("calismaz", "calisir"), "antigravity", tr).metin).toBe(tr.uyum.yalnizAntigravity);
  });

  it("seçili hedefte çalışmıyorsa kırmızı ve nedenli", () => {
    const r = uyumRozeti(ile("calisir", "calismaz"), "antigravity", tr);
    expect(r).toMatchObject({ metin: tr.uyum.calismaz("Antigravity"), renk: "kirmizi" });
    expect(r.title).toContain("Python gerekir");
    expect(uyumRozeti(ile("calismaz", "calisir"), "claude-sohbet", tr).renk).toBe("kirmizi");
  });

  it("ikisi de çalışır / ikisi de bilinmiyor", () => {
    expect(uyumRozeti(ile("calisir", "calisir"), "claude", tr)).toMatchObject({ metin: tr.uyum.ikisiDe, renk: "mavi" });
    expect(uyumRozeti(ile("bilinmiyor", "bilinmiyor"), "claude", tr)).toMatchObject({ metin: tr.uyum.bilinmiyor, renk: "soluk" });
    expect(uyumRozeti(ile("bilinmiyor", "calismaz"), "claude", tr).metin).toBe("Claude ? · Antigravity ✗");
  });
});
