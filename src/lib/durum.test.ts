import { describe, expect, it } from "vitest";
import { guncellemeSayisi, kartDurumu } from "./durum";
import { SHA_B, ornekKayit, ornekSkill } from "./ornekVeri";

describe("kartDurumu", () => {
  const s = ornekSkill();

  it("kayıt yoksa kur", () => {
    expect(kartDurumu(s, [], "claude")).toBe("kur");
  });

  it("aynı sha ile etkin kayıt varsa kurulu", () => {
    expect(kartDurumu(s, [ornekKayit()], "claude")).toBe("kurulu");
  });

  it("farklı sha ile etkin kayıt varsa guncelle", () => {
    expect(kartDurumu(s, [ornekKayit({ sha: SHA_B })], "claude")).toBe("guncelle");
  });

  it("kapalı kayıt varsa kapali", () => {
    expect(kartDurumu(s, [ornekKayit({ durum: "kapali" })], "claude")).toBe("kapali");
    expect(kartDurumu(s, [ornekKayit({ durum: "kapali", sha: SHA_B })], "claude")).toBe("kapali");
  });

  it("claude-sohbet hedefinde rehberli kayıt varsa rehberli", () => {
    expect(kartDurumu(s, [ornekKayit({ hedef: "claude-sohbet", durum: "rehberli" })], "claude-sohbet")).toBe("rehberli");
  });

  it("başka hedefteki kayıt hesaba katılmaz", () => {
    expect(kartDurumu(s, [ornekKayit({ hedef: "antigravity" })], "claude")).toBe("kur");
    expect(kartDurumu(s, [ornekKayit({ hedef: "claude-sohbet", durum: "rehberli" })], "claude")).toBe("kur");
  });

  it("başka skill'in kaydı hesaba katılmaz", () => {
    expect(kartDurumu(s, [ornekKayit({ skill_id: "baska" })], "claude")).toBe("kur");
  });
});

describe("guncellemeSayisi", () => {
  it("guncellemeSayisi_rehberliyi_saymaz", () => {
    const skills = [ornekSkill(), ornekSkill({ id: "sunum-yap" }), ornekSkill({ id: "excel" })];
    const kayitlar = [
      ornekKayit({ sha: SHA_B }), // güncelleme var
      ornekKayit({ skill_id: "sunum-yap" }), // güncel
      ornekKayit({ skill_id: "excel", hedef: "claude-sohbet", durum: "rehberli", sha: SHA_B }), // rehberli: sayılmaz
      ornekKayit({ skill_id: "katalogda-yok", sha: SHA_B }), // katalogda yok: sayılmaz
    ];
    expect(guncellemeSayisi(skills, kayitlar)).toBe(1);
  });
});
