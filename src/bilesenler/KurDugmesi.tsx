import { useRef, useState } from "react";
import { api, hataya, type Hedef, type HataYaniti } from "../api/tauri";
import { hataMetni, useMetinler, type Metinler } from "../i18n";
import type { Skill } from "../katalog/sema";
import { kartDurumu, type KartDurumu } from "../lib/durum";
import { ikinciTik } from "../lib/tik";
import { uyum } from "../lib/uyum";
import { hedefBulundu, TEK_TIK_HEDEFLER, useDepo } from "../state/depo";
import { OnayKutusu } from "./OnayKutusu";

type Onay = { baslik: string; metin: string; evet: string; coz(evet: boolean): void };
type KurSonucu = { tur: "tamam" } | { tur: "vazgecildi" } | { tur: "hata"; hata: HataYaniti };

const etiketler = (tr: Metinler): Record<KartDurumu, string> => ({
  kur: tr.dugmeler.kur,
  kurulu: tr.dugmeler.kurulu,
  guncelle: tr.dugmeler.guncelle,
  kapali: tr.dugmeler.kapali,
  rehberli: tr.dugmeler.rehberli,
});

const SINIF: Record<KartDurumu, string> = { kur: "kur", kurulu: "ok", guncelle: "up", kapali: "ghost", rehberli: "ghost" };

/**
 * Skill'in seçili hedefteki durumuna göre Kur / ✓ Kurulu / Güncelle düğmesi.
 * Kurulumla ilgili bütün akış (uyumluluk uyarısı, dolu klasör onayı, bildirim) burada yönetilir.
 */
export function KurDugmesi({ skill, buyuk }: { skill: Skill; buyuk?: boolean }) {
  const tr = useMetinler();
  const hedef = useDepo((d) => d.hedef);
  const kayitlar = useDepo((d) => d.kayitlar);
  const araclar = useDepo((d) => d.araclar);
  const ayarlar = useDepo((d) => d.ayarlar);
  const { git, bildir, kayitEkle } = useDepo.getState();

  const [mesgul, setMesgul] = useState(false);
  const [onay, setOnay] = useState<Onay | null>(null);
  const calisiyor = useRef(false);

  const durum = kartDurumu(skill, kayitlar, hedef);
  const u = uyum(skill, hedef);
  const hedefAdi = tr.hedefAdlari[hedef];
  const calismaz = u.durum === "calismaz" && (durum === "kur" || durum === "guncelle");
  // Seçili tek-tık hedef bu bilgisayarda yoksa (ilk açılışta hiç araç bulunmadı ya da hiçbiri seçilmedi)
  // kurulum denenmez; düğme araç seçimine götürür.
  const hedefYok = !calismaz && TEK_TIK_HEDEFLER.includes(hedef) && !hedefBulundu(araclar, hedef) && (durum === "kur" || durum === "guncelle");
  const title = calismaz
    ? u.neden
      ? tr.uyum.calismazNedenli(hedefAdi, u.neden)
      : tr.uyum.calismaz(hedefAdi)
    : hedefYok
      ? tr.kurulum.hedefBulunamadi(hedefAdi)
      : undefined;

  function onayIste(baslik: string, metin: string, evet: string): Promise<boolean> {
    return new Promise((coz) => setOnay({ baslik, metin, evet, coz }));
  }

  /** Tek hedefe kurar. Klasör doluysa kullanıcıya sorar ve onaylanırsa üzerine yazar. */
  async function hedefeKur(h: Hedef): Promise<KurSonucu> {
    try {
      kayitEkle(await api.skillKur(h, skill, false));
      return { tur: "tamam" };
    } catch (e) {
      const hata = hataya(e);
      if (hata.tur !== "HedefDolu") return { tur: "hata", hata };
    }
    const evet = await onayIste(tr.kurulum.hedefDoluBaslik, tr.kurulum.hedefDoluOnay, tr.kurulum.uzerineYaz);
    if (!evet) return { tur: "vazgecildi" };
    try {
      kayitEkle(await api.skillKur(h, skill, true));
      return { tur: "tamam" };
    } catch (e) {
      return { tur: "hata", hata: hataya(e) };
    }
  }

  /**
   * Kurulacak hedefler: seçili hedef ve "hepsine kur" açıksa seçili, bulunan öbür tek-tık hedefler.
   * Öbür hedeflerde skill zaten güncelse, kapalıysa ya da çalışmıyorsa o hedef atlanır.
   */
  function hedefler(): Hedef[] {
    if (!ayarlar.hepsine_kur || !TEK_TIK_HEDEFLER.includes(hedef)) return [hedef];
    const digerleri = TEK_TIK_HEDEFLER.filter(
      (h) =>
        h !== hedef &&
        ayarlar.secili_hedefler.includes(h) &&
        hedefBulundu(araclar, h) &&
        uyum(skill, h).durum !== "calismaz" &&
        ["kur", "guncelle"].includes(kartDurumu(skill, kayitlar, h)),
    );
    return [hedef, ...digerleri];
  }

  async function kur() {
    const liste = hedefler();
    const basarili: Hedef[] = [];
    const hatali: { h: Hedef; hata: HataYaniti }[] = [];
    for (const h of liste) {
      const ad = tr.hedefAdlari[h];
      if (uyum(skill, h).durum === "bilinmiyor" && kartDurumu(skill, kayitlar, h) === "kur") {
        const evet = await onayIste(tr.kurulum.uyumBilinmiyorBaslik, tr.uyum.bilinmiyorUyari(ad), tr.kurulum.yineDeKur);
        if (!evet) continue;
      }
      const sonuc = await hedefeKur(h);
      if (sonuc.tur === "tamam") basarili.push(h);
      else if (sonuc.tur === "hata") hatali.push({ h, hata: sonuc.hata });
    }

    const adlar = (l: Hedef[]) => l.map((h) => tr.hedefAdlari[h]).join(", ");
    if (hatali.length > 0) {
      const ilkHata = hataMetni(hatali[0].hata, tr);
      bildir({
        tur: "hata",
        metin: basarili.length > 0 ? `${tr.kurulum.kismenKuruldu(adlar(basarili), adlar(hatali.map((x) => x.h)))} ${ilkHata}` : ilkHata,
      });
      return;
    }
    if (basarili.length === 0) return;
    const desktopVar = basarili.includes("claude") && hedefBulundu(araclar, "claude-sohbet");
    bildir({
      tur: "basari",
      metin: liste.length === 1 ? tr.skill.kurulumSonrasi[basarili[0]] : tr.kurulum.hepsineKuruldu(adlar(basarili)),
      baglanti: desktopVar ? { metin: tr.skill.sohbetteDeKullan, ekran: { ad: "rehber", id: skill.id } } : undefined,
    });
  }

  async function tikla(e: React.MouseEvent) {
    e.stopPropagation();
    // Çift tıklamanın ikinci tıklaması (detail > 1) kurulum başlatmaz. Keşfet'teki "Detay" düğmesi skill
    // sayfasındaki büyük "Kur" ile aynı yerde; Detay'a çift tıklamak skill'i istemeden kuruyordu.
    // Klavyeyle basışta detail 0'dır.
    if (ikinciTik(e)) return;
    if (calisiyor.current) return;
    if (hedefYok) return git({ ad: "arac-secimi" });
    if (hedef === "claude-sohbet" || durum === "rehberli") return git({ ad: "rehber", id: skill.id });
    if (durum === "kapali") return git({ ad: "kurulu" });
    if (durum === "kurulu") return;
    calisiyor.current = true;
    setMesgul(true);
    try {
      await kur();
    } finally {
      calisiyor.current = false;
      setMesgul(false);
    }
  }

  const etiket = mesgul
    ? durum === "guncelle"
      ? tr.dugmeler.guncelleniyor
      : tr.dugmeler.kuruluyor
    : hedefYok
      ? tr.dugmeler.aracSec
      : etiketler(tr)[durum];
  const sinif = ["btn", hedefYok ? "ghost" : SINIF[durum], buyuk ? "big" : "", mesgul ? "mesgul" : "", calismaz ? "pasif" : ""].filter(Boolean).join(" ");

  return (
    <>
      <button
        type="button"
        className={sinif}
        disabled={calismaz || durum === "kurulu" || mesgul}
        aria-busy={mesgul || undefined}
        title={title}
        onClick={tikla}
      >
        {etiket}
      </button>
      {onay && (
        <OnayKutusu
          baslik={onay.baslik}
          metin={onay.metin}
          evet={onay.evet}
          onEvet={() => {
            setOnay(null);
            onay.coz(true);
          }}
          onHayir={() => {
            setOnay(null);
            onay.coz(false);
          }}
        />
      )}
    </>
  );
}
