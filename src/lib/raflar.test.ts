import { describe, expect, it } from "vitest";
import { tr } from "../i18n/tr";
import { ornekKatalog, ornekSkill } from "./ornekVeri";
import { katalogAyristir, raflariOlustur } from "./raflar";

describe("raflariOlustur", () => {
  it("raflar", () => {
    const haftanin = ornekSkill({ id: "haftanin", haftaninSkilli: true });
    const one1 = ornekSkill({ id: "one-1", oneCikan: true, kategori: "tasarim" });
    const one2 = ornekSkill({ id: "one-2", oneCikan: true });
    const kod = ornekSkill({ id: "kod", kategori: "kod-test" });
    const k = ornekKatalog([haftanin, one1, one2, kod]);

    const { haftanin: h, raflar } = raflariOlustur(k, tr);
    expect(h?.id).toBe("haftanin");
    expect(raflar[0].baslik).toBe(tr.raflar.yeniBaslayanlar);
    expect(raflar[0].kategori).toBeUndefined();
    expect(raflar[0].skills.map((s) => s.id)).toEqual(["one-1", "one-2"]);
    // Sonra skill'i olan kategoriler, katalogdaki kategori sırasıyla; boş kategoriye raf açılmaz.
    expect(raflar.slice(1).map((r) => r.kategori)).toEqual(["belge-ofis", "tasarim", "kod-test"]);
    expect(raflar[1].baslik).toBe("Belge & Ofis");
  });

  it("her rafta en fazla 8 skill, öne çıkan yoksa ilk raf açılmaz", () => {
    const skills = Array.from({ length: 12 }, (_, i) => ornekSkill({ id: `s${i}` }));
    const { haftanin, raflar } = raflariOlustur(ornekKatalog(skills), tr);
    expect(haftanin).toBeUndefined();
    expect(raflar).toHaveLength(1);
    expect(raflar[0].kategori).toBe("belge-ofis");
    expect(raflar[0].skills).toHaveLength(8);
  });
});

describe("katalogAyristir", () => {
  it("katalogAyristir_bozuk", () => {
    const r = katalogAyristir("{}");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.hata.length).toBeGreaterThan(0);
    const json = katalogAyristir("{bozuk");
    expect(json.ok).toBe(false);
    if (!json.ok) expect(json.hata.length).toBeGreaterThan(0);
  });

  it("geçerli katalog; bilinmeyen alan atılır, bilinmeyen kategori diger olur", () => {
    const k = ornekKatalog([ornekSkill({ kategori: "yeni-kategori" as never })]);
    const ham = { ...k, yeniAlan: 1, skills: [{ ...k.skills[0], bilinmeyen: true }] };
    const r = katalogAyristir(JSON.stringify(ham));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.katalog.skills[0].kategori).toBe("diger");
      expect("bilinmeyen" in r.katalog.skills[0]).toBe(false);
    }
  });
});
