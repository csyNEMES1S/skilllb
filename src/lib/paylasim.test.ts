import { describe, expect, it } from "vitest";
import { ornekKatalog, ornekSkill } from "./ornekVeri";
import { derinBaglanti, listeBaglantisi, listeCoz, listeEsle } from "./paylasim";

describe("paylasim", () => {
  it("listeBaglantisi_ve_coz_gidis_donus", () => {
    const l = { ad: "Ofis işleri & 2026", idler: ["pdf", "xlsx", "docx"] };
    const b = listeBaglantisi(l);
    expect(b).toBe("https://csynemes1s.github.io/skilllb-katalog/liste.html#v=1&s=pdf,xlsx,docx&ad=Ofis%20i%C5%9Fleri%20%26%202026");
    expect(listeCoz(b)).toEqual(l);
    expect(listeCoz(`Şu listeye bak: ${b} 👍`)).toEqual(l);
    expect(listeCoz(listeBaglantisi({ ad: "", idler: ["pdf"] }))).toEqual({ ad: "", idler: ["pdf"] });
  });

  it("listeCoz_skilllb_semasi", () => {
    expect(listeCoz("skilllb://liste?v=1&s=pdf,docx&ad=Benim%20listem")).toEqual({ ad: "Benim listem", idler: ["pdf", "docx"] });
    expect(listeCoz(derinBaglanti({ ad: "a", idler: ["pdf"] }))).toEqual({ ad: "a", idler: ["pdf"] });
    expect(listeCoz("skilllb://liste/?v=1&s=pdf")).toEqual({ ad: "", idler: ["pdf"] });
    expect(listeCoz("skilllb://baska?v=1&s=pdf")).toBeNull();
    expect(listeCoz("skilllb://liste?v=2&s=pdf")).toBeNull();
    expect(listeCoz("skilllb://liste?v=1&s=")).toBeNull();
  });

  it("listeCoz_gecersiz_idleri_atar", () => {
    const l = listeCoz("skilllb://liste?v=1&s=pdf,../etc,PDF,-x,docx,pdf,%3Cscript%3E,a".concat("b".repeat(64)));
    expect(l?.idler).toEqual(["pdf", "docx"]);
    expect(listeCoz("skilllb://liste?v=1&s=../x,A")).toBeNull();
  });

  it("listeCoz_100_siniri", () => {
    const idler = Array.from({ length: 150 }, (_, i) => `s${i}`);
    expect(listeCoz(`skilllb://liste?v=1&s=${idler.join(",")}`)?.idler).toHaveLength(100);
    expect(listeBaglantisi({ ad: "", idler }).split(",")).toHaveLength(100);
    expect(listeCoz(`skilllb://liste?v=1&s=pdf&ad=${"a".repeat(5000)}`)).toBeNull();
  });

  it("listeCoz_ad_temizlenir", () => {
    const l = listeCoz(`skilllb://liste?v=1&s=pdf&ad=${encodeURIComponent("<b>Ad</b>\u0000\u0007\n" + "ş".repeat(80))}`);
    expect(l?.ad).toBe("<b>Ad</b>" + "ş".repeat(51));
    expect(Array.from(l!.ad)).toHaveLength(60);
  });

  it("listeCoz_baska_alan_adi_null", () => {
    expect(listeCoz("https://evil.com/liste.html#v=1&s=pdf")).toBeNull();
    expect(listeCoz("https://csynemes1s.github.io.evil.com/skilllb-katalog/liste.html#v=1&s=pdf")).toBeNull();
    expect(listeCoz("http://csynemes1s.github.io/skilllb-katalog/liste.html#v=1&s=pdf")).toBeNull();
    expect(listeCoz("https://csynemes1s.github.io/baska/liste.html#v=1&s=pdf")).toBeNull();
    expect(listeCoz("https://x@csynemes1s.github.io/skilllb-katalog/liste.html#v=1&s=pdf")).toBeNull();
    expect(listeCoz("javascript:alert(1)")).toBeNull();
    expect(listeCoz("bağlantı yok")).toBeNull();
  });

  it("listeCoz_kotu_niyetli_baglantilar", () => {
    // Yol eklenmiş ya da kullanıcı adı taşıyan skilllb:// adresleri reddedilir.
    expect(listeCoz("skilllb://liste/../../x?v=1&s=pdf")).toBeNull();
    expect(listeCoz("skilllb://liste/baska?v=1&s=pdf")).toBeNull();
    expect(listeCoz("skilllb://u@liste?v=1&s=pdf")).toBeNull();
    expect(listeCoz("skilllb://liste:80?v=1&s=pdf")).toBeNull();
    expect(listeCoz("skilllb://liste%2F..?v=1&s=pdf")).toBeNull();
    // Birden çok s= varsa yalnız ilki kullanılır.
    expect(listeCoz("skilllb://liste?v=1&s=pdf&s=docx")?.idler).toEqual(["pdf"]);
    // Yüzde kodlu id'ler çözülüp aynı desenle denetlenir.
    expect(listeCoz("skilllb://liste?v=1&s=pdf%2Cdocx%2C%2E%2E%2Fx")?.idler).toEqual(["pdf", "docx"]);
    // Unicode benzeri karakterli id'ler (noktasız ı, tam genişlikli harf, sıfır genişlikli boşluk) atılır.
    const k = (...n: number[]) => String.fromCodePoint(...n);
    const idler = `pdf${k(0x131)},${k(0xff50)}df,p${k(0x200b)}df,docx`;
    expect(listeCoz(`skilllb://liste?v=1&s=${encodeURIComponent(idler)}`)?.idler).toEqual(["docx"]);
    // Addaki yön değiştirme ve görünmez biçim karakterleri silinir.
    const ad = `a${k(0x202e)}b${k(0x2066)}c${k(0x200b)}d${k(0xfeff)}e${k(0xad)}f`;
    const l = listeCoz(`skilllb://liste?v=1&s=pdf&ad=${encodeURIComponent(ad)}`);
    expect(l?.ad).toBe("abcdef");
    // Çok uzun girdi bakılmadan reddedilir.
    expect(listeCoz(`skilllb://liste?v=1&s=pdf,${"a,".repeat(3000)}`)).toBeNull();
  });

  it("listeEsle_bilinmeyen", () => {
    const k = ornekKatalog([ornekSkill({ id: "pdf" }), ornekSkill({ id: "docx" })]);
    const { bulunan, bilinmeyen } = listeEsle({ ad: "", idler: ["docx", "yok-boyle", "pdf"] }, k);
    expect(bulunan.map((s) => s.id)).toEqual(["docx", "pdf"]);
    expect(bilinmeyen).toEqual(["yok-boyle"]);
  });
});
