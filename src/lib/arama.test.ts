import { describe, expect, it } from "vitest";
import { ara } from "./arama";
import { ornekSkill } from "./ornekVeri";

const pdf = ornekSkill();
const sunum = ornekSkill({ id: "sunum-yap", ad: "Sunum Yap", kisaAciklama: "Konudan hazır slayt üret", kategori: "tasarim" });
const ilan = ornekSkill({ id: "is-ilani", ad: "İş İlanı Yazıcı", kisaAciklama: "Ilık bir dille ilan yaz", kategori: "yazi" });
const hepsi = [pdf, sunum, ilan];

describe("ara", () => {
  it("ara_turkce", () => {
    for (const q of ["PDF", "pdf", "ustası"]) {
      expect(ara(hepsi, q).map((s) => s.id), q).toContain("pdf-ustasi");
    }
    // Kategori adından ("Belge & Ofis") eşleşir.
    expect(ara(hepsi, "belge").map((s) => s.id)).toEqual(["pdf-ustasi"]);
    // "İ" ile "i" eşit sayılır.
    expect(ara(hepsi, "ilanı").map((s) => s.id)).toEqual(["is-ilani"]);
    expect(ara(hepsi, "İLANI").map((s) => s.id)).toEqual(["is-ilani"]);
    expect(ara(hepsi, "İş İlanı").map((s) => s.id)).toEqual(["is-ilani"]);
  });

  it("aksan duyarsız", () => {
    expect(ara(hepsi, "ustasi").map((s) => s.id)).toEqual(["pdf-ustasi"]);
    expect(ara(hepsi, "uret").map((s) => s.id)).toEqual(["sunum-yap"]);
    expect(ara(hepsi, "ılık").map((s) => s.id)).toEqual(["is-ilani"]);
  });

  it("boş arama hepsini döndürür, bütün kelimeler eşleşmeli", () => {
    expect(ara(hepsi, "  ")).toEqual(hepsi);
    expect(ara(hepsi, "pdf form").map((s) => s.id)).toEqual(["pdf-ustasi"]);
    expect(ara(hepsi, "pdf slayt")).toEqual([]);
  });

  it("adında geçenler önce gelir", () => {
    const aciklamada = ornekSkill({ id: "baska", ad: "Belge Okur", kisaAciklama: "Sunum dosyalarını okur", kategori: "belge-ofis" });
    expect(ara([aciklamada, sunum], "sunum").map((s) => s.id)).toEqual(["sunum-yap", "baska"]);
  });
});
