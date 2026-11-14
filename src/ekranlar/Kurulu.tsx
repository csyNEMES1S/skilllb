import { Fragment, useCallback, useEffect, useState } from "react";
import { api, hataya, type ElleEklenmis, type Hedef, type HataYaniti, type KurulumKaydi } from "../api/tauri";
import { OnayKutusu } from "../bilesenler/OnayKutusu";
import { PaylasDiyalogu } from "../bilesenler/PaylasDiyalogu";
import { SkillGorseli } from "../bilesenler/SkillGorseli";
import { UyumRozeti } from "../bilesenler/UyumRozeti";
import { hataMetni, useDil, useMetinler } from "../i18n";
import { yerelSkill } from "../lib/skillMetni";
import type { Skill } from "../katalog/sema";
import { guncellemeSayisi } from "../lib/durum";
import { listeCoz } from "../lib/paylasim";
import { ikinciTik } from "../lib/tik";
import { uyum } from "../lib/uyum";
import { kisaTarih } from "../lib/zaman";
import { HEDEF_SIRASI, hedefBulundu, TEK_TIK_HEDEFLER, useDepo } from "../state/depo";

type Filtre = "hepsi" | "guncellemeVar" | "uygulamadan" | "elle" | "rehberli";
const FILTRELER: Filtre[] = ["hepsi", "guncellemeVar", "uygulamadan", "elle", "rehberli"];

type Onay = { baslik: string; metin: string; evet: string; tehlikeli?: boolean; coz(evet: boolean): void };

/** Kurulu ekranındaki tek satır: uygulamanın kaydı ya da klasörde bulunan elle eklenmiş skill. */
type Satir =
  | { tur: "kayit"; anahtar: string; hedef: Hedef; kayit: KurulumKaydi; skill?: Skill; guncelleme: boolean }
  | { tur: "elle"; anahtar: string; hedef: Hedef; elle: ElleEklenmis };

const anahtar = (h: Hedef, id: string) => `${h}/${id}`;

/** Satırın görünen adı (sıralama ve arama için). */
function satirAdi(s: Satir): string {
  return s.tur === "elle" ? s.elle.ad : (s.skill?.ad ?? s.kayit.skill_id);
}

const kucuk = (m: string) => m.toLocaleLowerCase("tr");

/** Arama kutusu: görünen ad ya da klasör adı (skill kimliği) içinde geçiyorsa uyar. */
function aramayaUyar(s: Satir, q: string): boolean {
  if (!q) return true;
  const kimlik = s.tur === "elle" ? s.elle.ad : s.kayit.skill_id;
  return kucuk(satirAdi(s)).includes(q) || kucuk(kimlik).includes(q);
}

/** Güncellemesi olanlar önce, sonra ada göre (Türkçe sıralama). Elle eklenmiş onlarca skill'de aranan kolay bulunsun. */
function satirSirasi(a: Satir, b: Satir): number {
  const ga = a.tur === "kayit" && a.guncelleme ? 0 : 1;
  const gb = b.tur === "kayit" && b.guncelleme ? 0 : 1;
  return ga - gb || satirAdi(a).localeCompare(satirAdi(b), "tr", { sensitivity: "base" });
}

function klasorYolu(kok: string, ad: string): string {
  const ayrac = kok.includes("\\") ? "\\" : "/";
  return kok.endsWith(ayrac) ? kok + ad : kok + ayrac + ad;
}

function filtreyeUyar(s: Satir, f: Filtre): boolean {
  switch (f) {
    case "hepsi":
      return true;
    case "elle":
      return s.tur === "elle";
    case "guncellemeVar":
      return s.tur === "kayit" && s.guncelleme;
    case "uygulamadan":
      return s.tur === "kayit" && s.kayit.durum !== "rehberli";
    case "rehberli":
      return s.tur === "kayit" && s.kayit.durum === "rehberli";
  }
}

/** Kurulu ekranı (taslak "2 · Kurulu"): bütün hedeflerin kayıtları ve elle eklenmiş skill'ler, hedef başlıklarıyla gruplu. */
export function Kurulu() {
  const tr = useMetinler();
  const dil = useDil();
  const katalog = useDepo((d) => d.katalog);
  const kayitlar = useDepo((d) => d.kayitlar);
  const araclar = useDepo((d) => d.araclar);
  const ayarlar = useDepo((d) => d.ayarlar);
  const { bildir, git, yenile, kayitEkle } = useDepo.getState();

  const [filtre, setFiltre] = useState<Filtre>("hepsi");
  const [arama, setArama] = useState("");
  const [elle, setElle] = useState<Partial<Record<Hedef, ElleEklenmis[]>>>({});
  const [elleYuklendi, setElleYuklendi] = useState(false);
  /** Kaydı olup klasörü bulunamayan satırlar (Aç ya da Kapat "bulunamadı" hatası verince işaretlenir). */
  const [kayiplar, setKayiplar] = useState<Set<string>>(new Set());
  const [mesgul, setMesgul] = useState<string | null>(null);
  const [onay, setOnay] = useState<Onay | null>(null);
  const [paylas, setPaylas] = useState(false);
  const [listeGirdisi, setListeGirdisi] = useState("");
  const [listeHatasi, setListeHatasi] = useState(false);

  const tekTikBulunan = TEK_TIK_HEDEFLER.filter((h) => hedefBulundu(araclar, h));
  const bulunanAnahtari = tekTikBulunan.join(",");

  const elleYukle = useCallback(async () => {
    const hedefler = bulunanAnahtari ? (bulunanAnahtari.split(",") as Hedef[]) : [];
    const sonuc: Partial<Record<Hedef, ElleEklenmis[]>> = {};
    await Promise.all(
      hedefler.map(async (h) => {
        try {
          sonuc[h] = await api.elleEklenenler(h);
        } catch (e) {
          bildir({ tur: "hata", metin: hataMetni(hataya(e), tr) });
        }
      }),
    );
    setElle(sonuc);
    setElleYuklendi(true);
  }, [bulunanAnahtari, bildir]);

  useEffect(() => {
    void elleYukle();
  }, [elleYukle]);

  const skillBul = (id: string) => katalog?.skills.find((s) => s.id === id);

  const satirlar: Satir[] = [];
  for (const k of kayitlar) {
    const skill = skillBul(k.skill_id);
    satirlar.push({
      tur: "kayit",
      anahtar: anahtar(k.hedef, k.skill_id),
      hedef: k.hedef,
      kayit: k,
      skill,
      guncelleme: !!skill && k.durum !== "kapali" && skill.kaynak.sha !== k.sha,
    });
  }
  for (const h of TEK_TIK_HEDEFLER) {
    for (const e of elle[h] ?? []) {
      if (kayitlar.some((k) => k.hedef === h && k.skill_id === e.ad)) continue;
      satirlar.push({ tur: "elle", anahtar: anahtar(h, `elle:${e.ad}`), hedef: h, elle: e });
    }
  }

  const guncellenecekSayi = katalog ? guncellemeSayisi(katalog.skills, kayitlar) : 0;
  const rehberliGuncelleme = satirlar.filter((s) => s.tur === "kayit" && s.kayit.durum === "rehberli" && s.guncelleme).length;
  const q = kucuk(arama.trim());
  const gorunen = satirlar.filter((s) => filtreyeUyar(s, filtre) && aramayaUyar(s, q)).sort(satirSirasi);

  function onayIste(o: Omit<Onay, "coz">): Promise<boolean> {
    return new Promise((coz) => setOnay({ ...o, coz }));
  }

  /** Bir işi meşgul işaretiyle çalıştırır; bitince kayıtları ve elle listesini tazeler. */
  async function calistir(isim: string, is: () => Promise<void>) {
    if (mesgul) return;
    setMesgul(isim);
    try {
      await is();
    } catch (e) {
      bildir({ tur: "hata", metin: hataMetni(hataya(e), tr) });
    } finally {
      await Promise.all([yenile(), elleYukle()]);
      setMesgul(null);
    }
  }

  /** Tek hedefe kurar ya da günceller; klasör yabancıysa onay alıp üzerine yazar. Vazgeçilirse false. */
  async function kur(h: Hedef, s: Skill): Promise<boolean> {
    try {
      kayitEkle(await api.skillKur(h, s, false));
      return true;
    } catch (e) {
      const hata = hataya(e);
      if (hata.tur !== "HedefDolu") throw hata;
    }
    const evet = await onayIste({ baslik: tr.kurulum.hedefDoluBaslik, metin: tr.kurulum.hedefDoluOnay, evet: tr.kurulum.uzerineYaz });
    if (!evet) return false;
    kayitEkle(await api.skillKur(h, s, true));
    return true;
  }

  function klasorBulunamadiMi(h: HataYaniti) {
    return h.mesaj.includes("bulunamad");
  }

  function kayipIsaretle(a: string) {
    setKayiplar((k) => new Set(k).add(a));
  }

  async function tumunuGuncelle() {
    if (!katalog) return;
    const liste = kayitlar.flatMap((k) => {
      const s = skillBul(k.skill_id);
      return s && k.durum === "etkin" && s.kaynak.sha !== k.sha && TEK_TIK_HEDEFLER.includes(k.hedef) ? [{ h: k.hedef, s }] : [];
    });
    await calistir("tumu", async () => {
      let n = 0;
      const hatalar: HataYaniti[] = [];
      for (const { h, s } of liste) {
        try {
          if (await kur(h, s)) n++;
        } catch (e) {
          hatalar.push(hataya(e));
        }
      }
      if (hatalar.length > 0) bildir({ tur: "hata", metin: hataMetni(hatalar[0], tr) });
      else if (n > 0) bildir({ tur: "basari", metin: tr.kurulu.guncellendi(n) });
    });
  }

  async function yedekleriGoster() {
    try {
      await api.yedekKlasorunuAc();
    } catch (e) {
      bildir({ tur: "hata", metin: hataMetni(hataya(e), tr) });
    }
  }

  async function klasorAc(a: string, yol: string, kayitli: boolean) {
    try {
      await api.klasordeGoster(yol);
    } catch (e) {
      const h = hataya(e);
      if (kayitli && klasorBulunamadiMi(h)) kayipIsaretle(a);
      else bildir({ tur: "hata", metin: hataMetni(h, tr, { IzinsizYol: tr.hatalar.klasorAcilamiyor }) });
    }
  }

  async function kaldir(s: Satir, ad: string) {
    if (s.tur === "elle") {
      const evet = await onayIste({
        baslik: tr.kurulu.kaldirBaslik,
        metin: tr.kurulu.elleKaldirOnay(ad, s.elle.yol),
        evet: tr.dugmeler.evetKaldir,
        tehlikeli: true,
      });
      if (evet) await calistir(s.anahtar, () => api.skillKaldir(s.hedef, s.elle.ad));
      return;
    }
    if (s.kayit.durum === "rehberli") {
      const evet = await onayIste({
        baslik: tr.rehber.kaldirBaslik(ad),
        metin: tr.rehber.kaldirAdimlar.map((a, i) => `${i + 1}. ${a}`).join("  "),
        evet: tr.rehber.kaldirOnay,
        tehlikeli: true,
      });
      if (evet) await calistir(s.anahtar, () => api.rehberliKaldir(s.kayit.skill_id));
      return;
    }
    const kok = araclar.find((a) => a.hedef === s.hedef)?.skill_klasoru;
    const metin =
      s.kayit.durum === "kapali"
        ? tr.kurulu.kapaliKaldirOnay(ad)
        : kok
          ? tr.kurulu.kaldirOnay(ad, klasorYolu(kok, s.kayit.skill_id))
          : tr.kurulu.kaldirOnayYolsuz(ad);
    const evet = await onayIste({ baslik: tr.kurulu.kaldirBaslik, metin, evet: tr.dugmeler.evetKaldir, tehlikeli: true });
    if (!evet) return;
    await calistir(s.anahtar, async () => {
      await api.skillKaldir(s.hedef, s.kayit.skill_id);
      bildir({ tur: "basari", metin: tr.kurulu.kaldirildi(ad) });
    });
  }

  /** "hepsine kur" açıkken skill öbür tek-tık hedefte yoksa o hedefe de kurulabilir. */
  function oburHedef(s: Satir): Hedef | null {
    if (s.tur !== "kayit" || !s.skill || !ayarlar.hepsine_kur || !TEK_TIK_HEDEFLER.includes(s.hedef) || s.kayit.durum === "rehberli") return null;
    const diger = TEK_TIK_HEDEFLER.find((h) => h !== s.hedef);
    if (!diger || !ayarlar.secili_hedefler.includes(diger) || !hedefBulundu(araclar, diger)) return null;
    if (kayitlar.some((k) => k.hedef === diger && k.skill_id === s.kayit.skill_id)) return null;
    if (uyum(s.skill, diger).durum === "calismaz") return null;
    return diger;
  }

  async function digerineKur(h: Hedef, s: Skill) {
    if (uyum(s, h).durum === "bilinmiyor") {
      const evet = await onayIste({ baslik: tr.kurulum.uyumBilinmiyorBaslik, metin: tr.uyum.bilinmiyorUyari(tr.hedefAdlari[h]), evet: tr.kurulum.yineDeKur });
      if (!evet) return;
    }
    await calistir(anahtar(h, s.id), async () => {
      if (await kur(h, s)) bildir({ tur: "basari", metin: tr.skill.kurulumSonrasi[h] });
    });
  }

  /** Satırı çizer. (İç bileşen değil, düz işlev: her çizimde yeni bileşen tipi satırları yeniden kurup odağı kaybettirirdi.) */
  function satirCiz(s: Satir) {
    const kilitli = mesgul !== null;
    if (s.tur === "elle") {
      return (
        <div className="satir">
          <div className="satir-ikon bos" aria-hidden="true">
            ?
          </div>
          <div className="satir-metin">
            <span className="satir-baslik">
              <b className="satir-ad">{s.elle.ad}</b>
              <span className="rozet soluk">{tr.kurulu.elleEklenmis}</span>
            </span>
            <small>{tr.kurulu.elleBulundu(tr.hedefAdlari[s.hedef])}</small>
          </div>
          <div className="satir-eylemler">
            <button type="button" className="btn ghost" disabled={kilitli} onClick={() => void klasorAc(s.anahtar, s.elle.yol, false)}>
              {tr.dugmeler.klasoruAc}
            </button>
            <button type="button" className="btn del" disabled={kilitli} onClick={() => void kaldir(s, s.elle.ad)}>
              {tr.dugmeler.kaldir}
            </button>
          </div>
        </div>
      );
    }

    const { kayit: k, skill } = s;
    const ad = skill ? yerelSkill(skill, dil).ad : k.skill_id;
    const kayip = (kayiplar.has(s.anahtar) || k.klasor_var === false) && k.durum !== "rehberli";
    const kok = araclar.find((a) => a.hedef === k.hedef)?.skill_klasoru;
    const diger = oburHedef(s);
    const hedefAdi = tr.hedefAdlari[k.hedef];
    const bu = mesgul === s.anahtar;

    let aciklama: string;
    if (!skill) aciklama = tr.kurulu.katalogdaYok;
    else if (kayip) aciklama = tr.kurulu.klasorBulunamadiAciklama;
    else if (k.durum === "rehberli") aciklama = s.guncelleme ? tr.kurulu.yeniSurumVar(tr.skill.surumKisa(skill.surum)) : tr.kurulu.rehberliAciklama;
    else if (k.durum === "kapali") aciklama = tr.kurulu.kapaliAciklama;
    else if (s.guncelleme) aciklama = tr.kurulu.yeniSurumVar(tr.skill.surumKisa(skill.surum));
    else aciklama = tr.kurulu.kuruldu(kisaTarih(k.kurulma), hedefAdi);

    const dugmeler: JSX.Element[] = [];
    const guncelle = (
      <button
        key="guncelle"
        type="button"
        className={`btn up${bu ? " mesgul" : ""}`}
        disabled={kilitli}
        onClick={(e) =>
          ikinciTik(e)
            ? undefined
            : k.durum === "rehberli"
            ? git({ ad: "rehber", id: k.skill_id })
            : void calistir(s.anahtar, async () => {
                if (skill && (await kur(k.hedef, skill))) bildir({ tur: "basari", metin: tr.skill.kurulumSonrasi[k.hedef] });
              })
        }
      >
        {bu ? tr.dugmeler.guncelleniyor : tr.dugmeler.guncelle}
      </button>
    );
    if (skill) {
      if (kayip) dugmeler.push(guncelle);
      else if (k.durum === "rehberli") {
        if (s.guncelleme) dugmeler.push(guncelle);
      } else if (k.durum === "kapali") {
        dugmeler.push(
          <button
            key="ac"
            type="button"
            className="btn ghost"
            title={tr.kurulu.etkinlestirIpucu}
            disabled={kilitli}
            onClick={(e) => !ikinciTik(e) && void calistir(s.anahtar, () => api.skillAc(k.hedef, k.skill_id))}
          >
            {tr.kurulu.etkinlestir}
          </button>,
        );
      } else {
        if (s.guncelleme) dugmeler.push(guncelle);
        dugmeler.push(
          <button
            key="ac"
            type="button"
            className="btn ghost"
            title={tr.kurulu.klasoruAcIpucu}
            disabled={kilitli || !kok}
            onClick={() => kok && void klasorAc(s.anahtar, klasorYolu(kok, k.skill_id), true)}
          >
            {tr.kurulu.klasoruAc}
          </button>,
          <button
            key="kapat"
            type="button"
            className="btn ghost"
            disabled={kilitli}
            onClick={(e) =>
              !ikinciTik(e) &&
              void calistir(s.anahtar, async () => {
                try {
                  await api.skillKapat(k.hedef, k.skill_id);
                } catch (e) {
                  const h = hataya(e);
                  if (!klasorBulunamadiMi(h)) throw h;
                  kayipIsaretle(s.anahtar);
                }
              })
            }
          >
            {tr.dugmeler.kapat}
          </button>,
        );
      }
      if (diger && !kayip) {
        dugmeler.push(
          <button key="diger" type="button" className="btn ghost" disabled={kilitli} onClick={(e) => !ikinciTik(e) && void digerineKur(diger, skill)}>
            {tr.kurulu.deKur[diger]}
          </button>,
        );
      }
    }
    dugmeler.push(
      <button key="kaldir" type="button" className="btn del" disabled={kilitli} onClick={() => void kaldir(s, ad)}>
        {tr.dugmeler.kaldir}
      </button>,
    );

    return (
      <div className={`satir${k.durum === "kapali" ? " soluk" : ""}`}>
        {skill ? (
          <SkillGorseli skill={skill} boyut={40} className="satir-ikon" />
        ) : (
          <div className="satir-ikon bos" aria-hidden="true">
            ?
          </div>
        )}
        <div className="satir-metin">
          <span className="satir-baslik">
            <b className="satir-ad">{ad}</b>
            {skill && (
              <span className={`meta${s.guncelleme ? " yeni-surum" : ""}`}>
                {s.guncelleme ? `${k.sha.slice(0, 7)} → ${tr.skill.surumKisa(skill.surum)}` : tr.skill.surumKisa(skill.surum)}
              </span>
            )}
            {!skill && <span className="rozet kirmizi">{tr.kurulu.katalogdanKaldirilmis}</span>}
            {kayip && <span className="rozet kirmizi">{tr.kurulu.klasorBulunamadi}</span>}
            {k.durum === "kapali" && <span className="rozet soluk">{tr.kurulu.kapaliRozet}</span>}
            {k.durum === "rehberli" && <span className="rozet soluk">{tr.dugmeler.rehberli}</span>}
            {skill && !kayip && <UyumRozeti skill={skill} hedef={k.hedef} />}
          </span>
          <small title={aciklama}>{aciklama}</small>
        </div>
        <div className="satir-eylemler">{dugmeler}</div>
      </div>
    );
  }

  const bos = kayitlar.length === 0 && elleYuklendi && satirlar.length === 0;

  /** Paylaşılabilecekler: kaydı olan, katalogda bulunan skill'ler (her biri bir kez, ada göre). */
  const paylasilabilir = [...new Map(satirlar.flatMap((s) => (s.tur === "kayit" && s.skill ? [[s.skill.id, yerelSkill(s.skill, dil)] as const] : []))).values()].sort(
    (a, b) => a.ad.localeCompare(b.ad, "tr", { sensitivity: "base" }),
  );

  function listeyiAc() {
    const l = listeCoz(listeGirdisi);
    setListeHatasi(!l);
    if (l) git({ ad: "liste", liste: l });
  }

  return (
    <div className="kurulu">
      <div className="kurulu-ust">
        <h1>{tr.kurulu.baslik}</h1>
        <div className="kurulu-ust-eylemler">
          <button type="button" className="btn ghost" onClick={() => void yedekleriGoster()}>
            {tr.kurulu.yedekleriGoster}
          </button>
          <button type="button" className="btn ghost" onClick={() => setPaylas(true)}>
            {tr.paylasim.listemiPaylas}
          </button>
          <button
            type="button"
            className={`btn up${mesgul === "tumu" ? " mesgul" : ""}`}
            disabled={guncellenecekSayi === 0 || mesgul !== null}
            onClick={(e) => !ikinciTik(e) && void tumunuGuncelle()}
          >
            {mesgul === "tumu" ? tr.dugmeler.guncelleniyor : tr.kurulu.tumunuGuncelle(guncellenecekSayi)}
          </button>
        </div>
      </div>
      {rehberliGuncelleme > 0 && <p className="not">{tr.kurulu.rehberliAtlandi(rehberliGuncelleme)}</p>}

      <div className="satir-ust">
        <div className="cipler" role="group" aria-label={tr.kurulu.filtrelerEtiketi}>
          {FILTRELER.map((f) => (
            <button key={f} type="button" className={`cip${filtre === f ? " on" : ""}`} aria-pressed={filtre === f} onClick={() => setFiltre(f)}>
              {tr.kurulu.filtreler[f]}
            </button>
          ))}
        </div>
        <input
          type="search"
          className="kurulu-ara"
          placeholder={tr.kurulu.araPlaceholder}
          aria-label={tr.kurulu.araPlaceholder}
          value={arama}
          onChange={(e) => setArama(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape" && arama) {
              e.preventDefault();
              setArama("");
            }
          }}
        />
      </div>

      {bos && <p className="yer-tutucu">{tr.kurulu.bos}</p>}
      {!bos && gorunen.length === 0 && elleYuklendi && <p className="yer-tutucu">{tr.kurulu.filtreBos}</p>}

      {HEDEF_SIRASI.map((h) => {
        const grup = gorunen.filter((s) => s.hedef === h);
        if (grup.length === 0) return null;
        return (
          <section key={h} className="kurulu-grup" aria-labelledby={`kurulu-${h}`}>
            <div className="raf-ust">
              <h2 id={`kurulu-${h}`}>{tr.hedefAdlari[h]}</h2>
              <span className="meta">{tr.kurulu.grupSayisi(grup.length)}</span>
            </div>
            <div className="liste">
              {grup.map((s) => (
                <Fragment key={s.anahtar}>{satirCiz(s)}</Fragment>
              ))}
            </div>
          </section>
        );
      })}

      <form
        className="liste-ac"
        onSubmit={(e) => {
          e.preventDefault();
          listeyiAc();
        }}
      >
        <label className="meta" htmlFor="liste-ac-girdi">
          {tr.paylasim.listeAcEtiketi}
        </label>
        <div className="liste-ac-satir">
          <input
            id="liste-ac-girdi"
            type="text"
            placeholder={tr.paylasim.listeAcPlaceholder}
            value={listeGirdisi}
            onChange={(e) => {
              setListeHatasi(false);
              setListeGirdisi(e.currentTarget.value);
            }}
          />
          <button type="submit" className="btn ghost" disabled={!listeGirdisi.trim()}>
            {tr.paylasim.listeAc}
          </button>
        </div>
        {listeHatasi && (
          <p className="liste-ac-hata" role="alert">
            {tr.paylasim.gecersizBaglanti}
          </p>
        )}
      </form>

      {paylas && <PaylasDiyalogu skills={paylasilabilir} onKapat={() => setPaylas(false)} />}

      {onay && (
        <OnayKutusu
          baslik={onay.baslik}
          metin={onay.metin}
          evet={onay.evet}
          tehlikeli={onay.tehlikeli}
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
    </div>
  );
}
