import { useCallback, useEffect, useRef, useState } from "react";
import { api, hataya, type AracBilgisi, type Ayarlar, type Hedef } from "../api/tauri";
import logo from "../assets/logo.svg";
import { dilMi, hataMetni, metinlerAl, useMetinler } from "../i18n";
import { katalogAyristir } from "../lib/raflar";
import { HEDEF_SIRASI, hedefBulundu, useDepo, VARSAYILAN_AYARLAR } from "../state/depo";
import { KatalogHatasi } from "./KatalogHatasi";

/** Başlangıçtaki hedef: kayıtlı seçimlerden bulunan ilki, yoksa bulunan ilk araç. */
export function ilkHedef(ayarlar: Ayarlar, araclar: AracBilgisi[]): Hedef {
  const kayitli = ayarlar.secili_hedefler.find((h) => hedefBulundu(araclar, h));
  return kayitli ?? HEDEF_SIRASI.find((h) => hedefBulundu(araclar, h)) ?? "claude";
}

/**
 * Yalnız geliştirmede: ayarları değiştirmeden Keşfet'i görmek için `?ekran=kesfet` ya da
 * `VITE_ACILIS_EKRANI=kesfet`. Üretim derlemesinde `import.meta.env.DEV` false olduğundan etkisizdir.
 */
function gelistirmeKesfeteGit(): boolean {
  if (!import.meta.env.DEV) return false;
  if (import.meta.env.VITE_ACILIS_EKRANI === "kesfet") return true;
  return new URLSearchParams(window.location.search).get("ekran") === "kesfet";
}

const bekle = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Logo ve "Bilgisayarında Claude aranıyor…" ekranı. Araçları, ayarları, kayıtları ve kataloğu
 * paralel yükler; en az `enAzSure` ms görünür. Katalog yoksa hata ekranını gösterir.
 */
export function Acilis({ enAzSure = 800 }: { enAzSure?: number }) {
  const tr = useMetinler();
  const [hata, setHata] = useState<string | null>(null);
  const basladi = useRef(false);

  const yukle = useCallback(async () => {
    setHata(null);
    const baslangic = Date.now();
    const [araclarS, ayarlarS, kayitlarS, katalogS] = await Promise.allSettled([
      api.araclariBul(),
      api.ayarlariAl(),
      api.kayitlariAl(),
      api.katalogYukle(),
    ]);
    const kalan = enAzSure - (Date.now() - baslangic);
    if (kalan > 0) await bekle(kalan);

    const araclar = araclarS.status === "fulfilled" ? araclarS.value : [];
    const ayarlar = ayarlarS.status === "fulfilled" ? ayarlarS.value : { ...VARSAYILAN_AYARLAR };
    const kayitlar = kayitlarS.status === "fulfilled" ? kayitlarS.value : [];
    const { bildir, sifirla } = useDepo.getState();
    // Kayıtlı dil varsa o kullanılır; yoksa tarayıcı diliyle açılmış olan dil kalır.
    useDepo.setState({ araclar, ayarlar, kayitlar, hedef: ilkHedef(ayarlar, araclar), ...(dilMi(ayarlar.dil) ? { dil: ayarlar.dil } : {}) });
    const t = metinlerAl(useDepo.getState().dil);

    const yanHata = [araclarS, ayarlarS, kayitlarS].find((s): s is PromiseRejectedResult => s.status === "rejected");
    if (yanHata) bildir({ tur: "hata", metin: hataMetni(hataya(yanHata.reason), t) });

    if (katalogS.status === "rejected") {
      setHata(hataMetni(hataya(katalogS.reason), t, { Ag: t.katalog.internetYok }));
      return;
    }
    const sonuc = katalogAyristir(katalogS.value.json, t);
    if (!sonuc.ok) {
      setHata(sonuc.hata);
      return;
    }
    useDepo.setState({
      katalog: sonuc.katalog,
      cevrimdisi: katalogS.value.onbellekten ? (katalogS.value.uyari ?? t.katalog.cevrimdisi) : undefined,
    });
    sifirla(ayarlar.ilk_acilis_bitti || gelistirmeKesfeteGit() ? { ad: "kesfet" } : { ad: "arac-secimi" });
  }, [enAzSure]);

  useEffect(() => {
    // StrictMode efekti iki kez çalıştırır; yükleme bir kez yapılsın.
    if (basladi.current) return;
    basladi.current = true;
    void yukle();
  }, [yukle]);

  if (hata) return <KatalogHatasi mesaj={hata} onTekrar={() => void yukle()} />;

  return (
    <div className="acilis" aria-busy="true">
      <img className="acilis-logo" src={logo} alt={tr.acilis.logo} />
      <b className="acilis-ad">{tr.uygulamaAdi}</b>
      <span className="acilis-durum" role="status">
        {tr.acilis.araniyor}
      </span>
      <div className="cubuk" aria-hidden="true" />
    </div>
  );
}
