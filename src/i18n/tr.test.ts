import { describe, expect, it } from "vitest";
import { hataMetni, tr } from "./tr";

describe("hataMetni", () => {
  it("varsayılan olarak Rust'ın Türkçe mesajını kullanır", () => {
    expect(hataMetni({ tur: "IzinReddi", mesaj: "Bu klasöre yazılamadı: x." }, tr)).toBe("Bu klasöre yazılamadı: x.");
  });

  it("çağıran tarafın bağlama özel metni önce gelir", () => {
    expect(hataMetni({ tur: "IzinsizYol", mesaj: "Uygulama bu yola yazamaz: x" }, tr, { IzinsizYol: tr.hatalar.klasorAcilamiyor })).toBe(
      "Bu klasör açılamıyor.",
    );
  });

  it("bilinmeyen tür ya da boş mesaj için genel metin", () => {
    expect(hataMetni({ tur: "Bilinmiyor", mesaj: "" }, tr)).toBe(tr.hatalar.beklenmeyen);
    expect(hataMetni({ tur: "Bilinmiyor", mesaj: "command not found" }, tr)).toContain("command not found");
    expect(hataMetni({ tur: "Bilinmiyor", mesaj: "command not found" }, tr)).toContain(tr.hatalar.beklenmeyen);
  });

  it("Task 3 inceleme notlarındaki metinler var", () => {
    expect(tr.kurulum.hedefDoluOnay).toContain("Mevcut klasör yedeklenecek (SkillLB veri klasörü › yedek)");
    expect(tr.kurulu.elleKaldirOnay("benim-skillim", "C:/kok/benim-skillim")).toContain("yedeğe taşınır");
    expect(tr.kurulu.yedekleriGoster).toBe("Yedekleri göster");
    expect(tr.kurulu.klasorBulunamadi).toBe("Klasör bulunamadı");
  });
});
