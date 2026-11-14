// Kullanıcıya görünen bütün metinler. Bileşenlerde metin sabiti yazılmaz.
import type { HataYaniti, Hedef } from "../api/tauri";
import type { KategoriId } from "../katalog/sema";

const BILINEN_HATA_TURLERI = ["Ag", "IzinReddi", "IzinsizYol", "Gecersiz", "HedefDolu", "AracYok", "Io"] as const;
type BilinenHataTuru = (typeof BILINEN_HATA_TURLERI)[number];

export const tr = {
  uygulamaAdi: "SkillLB",

  dilSecici: {
    etiket: "Arayüz dili",
    kisa: (kod: string) => `${kod.toUpperCase()} ▾`,
  },

  /** Katalogdaki kategori adları (katalog Türkçe yayınlar; diğer diller kendi adlarını verir). */
  kategoriAdlari: {
    "belge-ofis": "Belge & Ofis",
    tasarim: "Tasarım",
    "kod-test": "Kod & Test",
    "veri-grafik": "Veri & Grafik",
    yazi: "Yazı",
    guvenlik: "Güvenlik",
    diger: "Diğer",
  } satisfies Record<KategoriId, string>,

  hedefAdlari: {
    claude: "Claude Code",
    "claude-sohbet": "Claude Desktop (sohbet)",
    antigravity: "Antigravity",
  } satisfies Record<Hedef, string>,
  /** "X'e kurulacak" cümlesindeki ekli biçim. */
  hedefeKurulacak: {
    claude: "Claude Code'a kurulacak",
    "claude-sohbet": "Claude Desktop sohbetine rehberle eklenecek",
    antigravity: "Antigravity'ye kurulacak",
  } satisfies Record<Hedef, string>,

  acilis: {
    araniyor: "Bilgisayarında Claude aranıyor…",
    logo: "SkillLB logosu",
  },

  hosgeldin: {
    pencereBasligi: "SkillLB — Hoş geldin",
    baslik: "Skill'leri nereye kuralım?",
    bulundu: (n: number) =>
      n === 0
        ? "Bilgisayarında Claude ya da Antigravity bulunamadı. Klasörü kendin gösterebilirsin."
        : `Bilgisayarında ${n} araç bulundu. Birini seç, sonra istediğin zaman değiştirebilirsin.`,
    tekTik: "tek tık kurulum",
    rehberli: "rehberli kurulum",
    desktopAciklama: "Code sekmesi tek tık · sohbet tarafı 2 tık + rehber",
    skillKurulu: (n: number) => `${n} skill kurulu`,
    ortakKlasorNotu: "Claude Code ve Claude Desktop aynı skill klasörünü kullanır; bir kez kurman ikisi için de yeter.",
    bulunamadi: "Bulunamadı",
    sec: "Seç",
    secildi: "Seçildi",
    bulunamadiMi: "Bulunamadı mı?",
    bulunamadiAciklama: "Klasörü kendin göster ya da Claude'u indir",
    klasorSec: "Klasör seç",
    hepsineKur: "Birden fazla araç seçtiysem her skill'i hepsine kur",
    devam: "Devam",
    hicBulunamadi: "Claude ya da Antigravity bulunamadı. Kuruluysa klasörünü göster, değilse indirme sayfaları:",
    claudeIndir: "Claude'u indir ↗",
    antigravityIndir: "Antigravity'yi indir ↗",
  },

  ustCubuk: {
    kesfet: "Keşfet",
    kategoriler: "Kategoriler",
    kurulu: (n: number) => `Kurulu (${n})`,
    araPlaceholder: "Skill ara…",
    araKisayol: "Skill ara (Ctrl+K)",
    kurulacakYer: (ad: string) => `Kurulacak yer: ${ad} ▾`,
    geri: "← Geri",
    hedefMenusu: "Kurulacak yeri seç",
    hedefYok: "Kurulacak yer seçilmedi. Hoş geldin ekranından bir araç seç.",
    araclariDegistir: "Araçları değiştir…",
  },

  kesfet: {
    haftaninSkilli: "Haftanın skill'i",
    detay: "Detay",
    tumu: "Tümü",
    tumunuGor: "Tümünü gör →",
    yalnizUyumlular: "Yalnız uyumluları göster",
    aramaSonucu: (n: number, q: string) => `"${q}" için ${n} skill bulundu`,
    aramaBos: (q: string) => `"${q}" için skill bulunamadı. Başka bir kelimeyle dene.`,
    katalogBos: "Katalogda henüz skill yok.",
    kategoriler: "Kategoriler",
    haftaninMeta: (aciklama: string, yildiz: string, yazar: string) => `${aciklama.replace(/[.\s]+$/, "")} · ${yildiz} · ${yazar}`,
    uyumluGizlendi: (n: number, hedef: string) => `${hedef} ile çalışmayan ${n} skill gizlendi.`,
    filtreBos: "Bu seçimle gösterilecek skill yok. Kategori ya da uyumluluk filtresini değiştir.",
  },

  kategori: {
    skillSayisi: (n: number) => `${n} skill`,
    bos: "Bu kategoride henüz skill yok.",
  },

  raflar: {
    yeniBaslayanlar: "Yeni başlayanlar için",
  },

  kart: {
    dogrulandi: "doğrulandı",
    yildiz: (n: number) => (n >= 1000 ? `★ ${(n / 1000).toFixed(n >= 10000 ? 0 : 1).replace(".", ",")}k` : `★ ${n}`),
  },

  dugmeler: {
    kur: "Kur",
    kurulu: "✓ Kurulu",
    guncelle: "Güncelle",
    ac: "Aç",
    kapat: "Kapat",
    kaldir: "Kaldır",
    kapali: "Kapalı",
    rehberli: "Rehberli",
    kuruluyor: "Kuruluyor…",
    guncelleniyor: "Güncelleniyor…",
    kaldiriliyor: "Kaldırılıyor…",
    kopyala: "Kopyala",
    kopyalandi: "Kopyalandı",
    tekrarDene: "Tekrar dene",
    iptal: "Vazgeç",
    tamam: "Tamam",
    evetKaldir: "Evet, kaldır",
    devamEt: "Devam et",
    klasoruAc: "Klasörü aç",
    aracSec: "Araç seç",
  },

  uyum: {
    ikisiDe: "Claude ✓ · Antigravity ✓",
    yalnizClaude: "Yalnızca Claude",
    yalnizAntigravity: "Yalnızca Antigravity",
    bilinmiyor: "uyumluluk bilinmiyor",
    /** Tek araçta bilinmeyen durum için iki aracın kısa özeti, ör. "Claude ✓ · Antigravity ?". */
    ozet: (claude: string, antigravity: string) => `Claude ${claude} · Antigravity ${antigravity}`,
    isaret: { calisir: "✓", bilinmiyor: "?", calismaz: "✗" },
    isaretAciklama: "✓ çalışır · ? henüz denenmedi · ✗ çalışmaz",
    calismaz: (ad: string) => `${ad} ile çalışmaz`,
    calismazNedenli: (ad: string, neden: string) => `${ad} ile çalışmaz: ${neden}`,
    bilinmiyorUyari: (ad: string) =>
      `Bu skill'in ${ad} ile çalışıp çalışmadığı henüz denenmedi. Kurabilirsin; çalışmazsa Kurulu ekranından kaldırabilirsin.`,
    sahibiDenedi: "Katalog sahibi denedi",
  },

  skill: {
    sekmeler: {
      genel: "Genel bakış",
      nasil: "Nasıl kullanılır",
      ornekler: (n: number) => `Örnekler (${n})`,
      github: "GitHub",
    },
    neIseYarar: "Ne işe yarar?",
    nasilKullanilir: "Nasıl kullanılır?",
    ornekCumleler: "Şunlardan birini yazabilirsin",
    /** Örnek cümlelerin bu dilde çevirisi yoksa gösterilen not (Türkçede boş). */
    ornekCumlelerDilNotu: "",
    ornekler: "Örnekler",
    orneklerAlt: "insanların bu skill ile yaptıkları",
    orneklerBos: "Henüz örnek yok",
    orneklerBosAlt: "Bu skill ile bir şey yaptıysan katalog sahibine gönder, burada gösterilsin.",
    izle: "İzle ↗",
    githubdaAc: "GitHub'da aç ↗",
    dosyalar: "Dosyalar",
    bilgiler: "Bilgiler",
    surum: "Sürüm",
    guncelleme: "Güncelleme",
    boyut: "Boyut",
    lisans: "Lisans",
    calisir: "Çalışır",
    kaynak: "Kaynak",
    kaynakLink: "GitHub ↗",
    yazar: "Yazar",
    lisansYok: "Lisans belirtilmemiş",
    lisansKisitli: "Kısıtlı lisans: yalnızca kaynaktan indirilir",
    guvenlik: "Güvenlik",
    betikYok: "Bu skill betik çalıştırmaz.",
    betikVar: (n: number) => `Bu skill ${n} betik çalıştırır.`,
    agVar: "İnternete bağlanabilir.",
    agYok: "İnternete bağlandığına dair bir iz yok.",
    dosyalariGor: "Dosyaları gör",
    benzerler: "Bunlar da işine yarar",
    bulunamadi: "Bu skill katalogda bulunamadı. Kataloğu yenileyip tekrar dene.",
    boyutKb: (kb: number) => `${kb.toLocaleString("tr-TR")} KB`,
    /** Tarih biçimli sürüm ("2026-11-06") "v" almaz. */
    surumKisa: (v: string) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v : `v${v}`),
    hemenDene: "Hemen dene",
    sekmelerEtiketi: "Skill bölümleri",
    onceSonra: "Önce / sonra görselleri",
    dosyaSayisi: (n: number) => `${n} dosya`,
    readmeBos: "Bu skill'in açıklama dosyası boş.",
    videoKapak: "Video kapağı",
    kurulumSonrasi: {
      claude: "Kuruldu. Kullanmak için Claude'u yeniden aç.",
      "claude-sohbet": "Zip hazır. Rehberdeki adımlarla Claude Desktop'a ekle.",
      antigravity: "Kuruldu. Antigravity'de sağ paneldeki Customizations menüsünden etkin olduğunu kontrol et.",
    } satisfies Record<Hedef, string>,
    sohbetteDeKullan: "Sohbette de kullanmak ister misin?",
    sohbetteDeKullanAciklama: "Claude Desktop'ın sohbet tarafı için kısa bir rehberle zip dosyasını ekleyebilirsin.",
    rehberiAc: "Rehberi aç",
    simdiDegil: "Şimdi değil",
  },

  /** Kayıtta `nasilKullanilir` yoksa gösterilen adımlar. */
  varsayilanAdimlar: {
    claude: ["Kur'a bas", "Claude'u yeniden aç", "Aşağıdaki cümlelerden birini yaz"],
    "claude-sohbet": [
      "Kur'a bas, zip dosyası hazırlansın",
      "Claude Desktop'ta Ayarlar'ı aç, \"Skill yükle\"ye bas ve zip'i sürükle",
      "Skill'i aç, sohbette aşağıdaki cümlelerden birini yaz",
    ],
    antigravity: [
      "Kur'a bas",
      "Antigravity'de sağ paneldeki Customizations menüsünden skill'in açık olduğunu kontrol et",
      "Aşağıdaki cümlelerden birini yaz",
    ],
  } satisfies Record<Hedef, readonly string[]>,

  rehber: {
    baslik: (ad: string) => `${ad} — Claude Desktop'a ekle`,
    hazirlaniyor: "Zip dosyası hazırlanıyor…",
    zipHazir: (dosya: string) => `${dosya} hazır`,
    zipYeri: "Kaydedildiği yer:",
    klasoruAc: "Klasörü aç",
    adim1: "Claude Desktop'ta Ayarlar'ı aç",
    adim2: "\"Skill yükle\"ye bas, zip'i sürükle",
    adim3: "Skill'i aç, sohbette dene",
    adimGorseli: (n: number) => `Adım ${n} için örnek ekran`,
    zipHatasi: "Zip dosyası hazırlanamadı",
    onaylandi: (ad: string) => `${ad} rehberli kurulum olarak kaydedildi.`,
    desktopuAc: "Claude Desktop'ı aç",
    yukledim: "Yükledim, tamam",
    kaldirBaslik: (ad: string) => `${ad} skill'ini Claude Desktop'tan kaldır`,
    kaldirAdimlar: [
      "Claude Desktop'ta Ayarlar'ı aç",
      "Skills bölümünde bu skill'i bul",
      "Skill'in menüsünden kaldır'ı seç",
    ],
    kaldirOnay: "Claude'dan kaldırdım, kaydı sil",
    guncelleAciklama: "Yeni sürümün zip'i hazırlandı. Eski skill'i Claude Desktop'tan kaldırıp yenisini yükle.",
  },

  kurulum: {
    hedefDoluBaslik: "Bu adda bir klasör zaten var",
    hedefDoluOnay:
      "Bu klasörü SkillLB kurmamış. Mevcut klasör yedeklenecek (SkillLB veri klasörü › yedek), yerine bu skill kurulacak. Devam edilsin mi?",
    hepsineKuruldu: (adlar: string) => `Kuruldu: ${adlar}`,
    kismenKuruldu: (basarili: string, hatali: string) => `${basarili} için kuruldu, ${hatali} için kurulamadı.`,
    uzerineYaz: "Üzerine yaz",
    uyumBilinmiyorBaslik: "Uyumluluk henüz denenmedi",
    yineDeKur: "Yine de kur",
    hedefBulunamadi: (ad: string) => `${ad} bu bilgisayarda bulunamadı. Araç seçiminden kurulacak yeri seç ya da klasörünü göster.`,
  },

  kurulu: {
    baslik: "Kurulu",
    filtreler: {
      hepsi: "Hepsi",
      guncellemeVar: "Güncelleme var",
      uygulamadan: "Uygulamadan kurulan",
      elle: "Elle eklenmiş",
      rehberli: "Rehberli",
    },
    tumunuGuncelle: (n: number) => `Tümünü güncelle (${n})`,
    kuruldu: (tarih: string, arac: string) => `Kuruldu: ${tarih} · ${arac}`,
    yeniSurum: (eski: string, yeni: string) => `${eski} → ${yeni}`,
    elleEklenmis: "elle eklenmiş",
    elleAciklama: "Bu uygulamadan kurulmadı, klasörde bulundu",
    rehberliAciklama: "Claude Desktop sohbetine rehberle eklendi",
    kapaliAciklama: "Kapalı: silinmedi, Aç'a basınca geri gelir",
    katalogdaYok: "Bu skill artık katalogda yok",
    klasorBulunamadi: "Klasör bulunamadı",
    klasorBulunamadiAciklama: "Kayıtta var ama klasörü silinmiş. Güncelle ile yeniden kurabilir ya da kaydı kaldırabilirsin.",
    yedekleriGoster: "Yedekleri göster",
    kaldirOnay: (ad: string, yol: string) => `${ad} kaldırılsın mı? Şu klasör silinir: ${yol}`,
    kaldirOnayYolsuz: (ad: string) => `${ad} kaldırılsın mı? Skill klasörü silinir.`,
    kapaliKaldirOnay: (ad: string) => `${ad} kaldırılsın mı? Kapalıyken SkillLB veri klasöründe (kapali) duran kopyası silinir.`,
    elleKaldirOnay: (ad: string, yol: string) =>
      `${ad} SkillLB tarafından kurulmadı. Kaldırırsan ${yol} silinmez, yedeğe taşınır (SkillLB veri klasörü › yedek). "Yedekleri göster" ile geri alabilirsin.`,
    araPlaceholder: "Kurulu skill'lerde ara",
    rehberliAtlandi: (n: number) => `${n} skill'in sohbet tarafında elle güncellenmesi gerekiyor.`,
    bos: "Henüz skill kurmadın. Keşfet'ten bir skill seç ve Kur'a bas.",
    /** Etkin skill'in klasörünü gezginde gösteren "Aç" (kapalı skill'i açan düğmeden ayrı). */
    klasoruAc: "Aç",
    klasoruAcIpucu: "Skill klasörünü dosya gezgininde göster",
    /** Kapalı skill'i yeniden etkinleştiren "Aç". */
    etkinlestir: "Aç",
    etkinlestirIpucu: "Skill'i yeniden etkinleştir",
    katalogdanKaldirilmis: "Katalogdan kaldırılmış",
    kapaliRozet: "kapalı",
    deKur: {
      claude: "Claude Code'a da kur",
      "claude-sohbet": "Sohbete de ekle",
      antigravity: "Antigravity'ye de kur",
    } satisfies Record<Hedef, string>,
    yeniSurumVar: (surum: string) => `Yeni sürüm var: ${surum}`,
    guncellendi: (n: number) => `${n} skill güncellendi.`,
    kaldirBaslik: "Skill kaldırılsın mı?",
    kaldirildi: (ad: string) => `${ad} kaldırıldı.`,
    elleBulundu: (arac: string) => `Bu uygulamadan kurulmadı, ${arac} klasöründe bulundu`,
    filtreBos: "Bu filtreye uyan skill yok.",
    filtrelerEtiketi: "Kurulu skill'leri süz",
    grupSayisi: (n: number) => `${n} skill`,
  },

  paylasim: {
    listemiPaylas: "Listemi paylaş",
    diyalogBaslik: "Skill listeni paylaş",
    diyalogAciklama: "Seçtiğin skill'ler tek bir bağlantıya dönüşür. Arkadaşın bağlantıyı açınca listeyi görür ve SkillLB ile hepsini kurabilir.",
    adEtiketi: "Listenin adı (isteğe bağlı)",
    adPlaceholder: "Ör. Ofis işleri için",
    secimEtiketi: "Listeye girecek skill'ler",
    secimSayisi: (n: number, toplam: number) => `${n} / ${toplam} seçili`,
    paylasilacakYok: "Paylaşılacak skill yok. Önce katalogdan bir skill kur.",
    baglantiyiKopyala: "Bağlantıyı kopyala",
    kopyalandi: "Bağlantı kopyalandı. Arkadaşına gönderebilirsin.",
    kapat: "Kapat",
    listeAcEtiketi: "Sana gönderilen bir liste bağlantısını aç",
    listeAcPlaceholder: "Liste bağlantısını yapıştır",
    listeAc: "Listeyi aç",
    gecersizBaglanti: "Bu bir SkillLB liste bağlantısı değil. Bağlantıyı eksiksiz kopyalayıp tekrar dene.",
    varsayilanAd: "Paylaşılan skill listesi",
    ekranAlt: (n: number) => `${n} skill içeren bir liste seninle paylaşıldı.`,
    hepsiniKur: (n: number) => `Hepsini kur (${n})`,
    kuruluyor: (i: number, n: number) => `Kuruluyor… (${i}/${n})`,
    katalogdaYok: "Bu skill katalogda yok",
    zatenKurulu: "Zaten kurulu, atlandı",
    calismazAtlandi: (ad: string) => `${ad} ile çalışmadığı için atlandı`,
    klasorDoluAtlandi: "Aynı adda bir klasör var, atlandı. Skill sayfasından tek tek kurabilirsin.",
    hataAtlandi: (mesaj: string) => `Kurulamadı: ${mesaj}`,
    kuruldu: "Kuruldu",
    ozet: (kurulan: number, atlanan: number) => `${kurulan} kuruldu, ${atlanan} atlandı.`,
    onayBaslik: "Listedeki skill'ler kurulsun mu?",
    onayMetni: (n: number, hedef: string, bilinmeyen: number) =>
      `${n} skill ${hedef} klasörüne kurulacak.` +
      (bilinmeyen > 0 ? ` Bunlardan ${bilinmeyen} tanesinin ${hedef} ile çalışıp çalışmadığı henüz denenmedi.` : "") +
      " Kurulu olanlar ve çalışmayanlar atlanır.",
    sohbetNotu: "Claude Desktop sohbet tarafında skill'ler tek tek, rehberle eklenir.",
    rehber: "Rehberle ekle",
    kurulacakYok: "Bu listede seçili yere kurulacak yeni skill yok.",
  },

  katalog: {
    yukleniyor: "Katalog yükleniyor…",
    cevrimdisi: "İnternete bağlanılamadı, son indirilen katalog gösteriliyor.",
    internetYok: "İnternet yok ve daha önce indirilmiş bir katalog bulunamadı. Bağlantını kontrol edip tekrar dene.",
    hataBaslik: "Katalog yüklenemedi",
  },

  ayarlar: {
    klasorUyarisiBaslik: "Bu klasörden emin misin?",
    klasorSecBaslik: (ad: string) => `${ad} için skill klasörünü seç`,
  },

  hatalar: {
    beklenmeyen: "Beklenmeyen bir hata oldu. Uygulamayı kapatıp yeniden açmayı dene.",
    klasorAcilamiyor: "Bu klasör açılamıyor.",
    katalogOkunamadi: "Katalog dosyası okunamadı (bozuk JSON). Tekrar dene; sorun sürerse uygulamayı güncelle.",
    katalogGecersiz: "Katalog bu uygulama sürümüyle okunamadı. Tekrar dene; sorun sürerse uygulamayı güncelle.",
    kopyalanamadi: "Kopyalanamadı. Metni seçip elle kopyalayabilirsin.",
    /** Rust hata mesajları Türkçedir: bu dilde ayrıca çevrilmiş metin gerekmez. */
    rustMesajiYeterli: true,
    /** Bilinen hata türlerinin genel metni (Rust mesajı ayrıntı olarak parantez içinde eklenir). */
    turler: {
      Ag: "İnternete bağlanılamadı. Bağlantını kontrol edip tekrar dene.",
      IzinReddi: "Dosyaya erişilemedi. Claude ya da Antigravity açıksa kapatıp tekrar dene.",
      IzinsizYol: "SkillLB bu klasöre yazamaz.",
      Gecersiz: "İstek geçersiz. Kataloğu yenileyip tekrar dene.",
      HedefDolu: "Bu adda bir klasör zaten var.",
      AracYok: "Seçili araç bu bilgisayarda bulunamadı. Araç seçiminden başka bir yer seç.",
      Io: "Dosya işlemi başarısız oldu. Tekrar dene.",
    } satisfies Record<BilinenHataTuru, string>,
  },
};

/**
 * Hata yanıtının kullanıcı metni. Rust mesajları zaten Türkçe ve "ne oldu + ne yapmalı" biçiminde
 * olduğundan Türkçede `mesaj` kullanılır; başka dillerde türün çevrilmiş metni ve parantez içinde `mesaj`. Bağlama özel metinler `ozel` ile verilir
 * (ör. `klasordeGoster` için `{ IzinsizYol: tr.hatalar.klasorAcilamiyor }`).
 */
export function hataMetni(h: HataYaniti, t: Metinler, ozel: Partial<Record<string, string>> = {}): string {
  const o = ozel[h.tur];
  if (o) return o;
  const mesaj = h.mesaj.trim();
  if (bilinenMi(h.tur)) {
    if (t.hatalar.rustMesajiYeterli && mesaj) return mesaj;
    // Başka dillerde Rust'ın Türkçe mesajı yalnız ayrıntı olarak, parantez içinde eklenir.
    return mesaj ? `${t.hatalar.turler[h.tur]} (${mesaj})` : t.hatalar.turler[h.tur];
  }
  return mesaj ? `${t.hatalar.beklenmeyen} (${mesaj})` : t.hatalar.beklenmeyen;
}

const bilinenMi = (tur: string): tur is BilinenHataTuru => (BILINEN_HATA_TURLERI as readonly string[]).includes(tur);

/** Bütün dil dosyalarının uyması gereken yapı (kaynak dil Türkçe). */
export type Metinler = typeof tr;
