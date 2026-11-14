import { describe, expect, it } from "vitest";
import { goreliZaman, kisaTarih } from "./zaman";

describe("zaman", () => {
  const simdi = new Date("2026-11-14T12:00:00Z");

  it("goreli_gun", () => {
    expect(goreliZaman("2026-11-11T10:00:00Z", simdi)).toBe("3 gün önce");
    expect(goreliZaman("2026-11-13T11:00:00Z", simdi)).toBe("dün");
  });

  it("goreli_gecersiz_bos", () => {
    expect(goreliZaman("dün", simdi)).toBe("");
  });

  it("kisa_tarih", () => {
    expect(kisaTarih("2026-11-10T10:00:00Z")).toBe("10 Kas 2026");
  });
});
