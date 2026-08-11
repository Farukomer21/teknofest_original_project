/** Sartname ve tasarim dokumanindaki sabit kurallar tek yerde. */
export const RULES = {
  /** Kayit ust siniri: 5 dakika. */
  recordingLimitSeconds: 300,
  /** AI inference ust siniri: 10 dakika. */
  inferenceLimitSeconds: 600,
  /** QoD oturum suresi (saniye) — POST /sessions duration alani. */
  qodDurationSeconds: 600,
  /** qosStatus AVAILABLE beklenirken izin verilen deneme sayisi (1 sn arayla). */
  qodPollAttempts: 10,
  qodPollIntervalMs: 1000,
  /** Dogrulanmis oturumun omru. */
  sessionTtlSeconds: 20 * 60,
  /** AI sonucu icin polling araligi. */
  resultPollIntervalMs: 3000,
  /** Chunk'li yukleme: yeniden deneme ust siniri. */
  uploadMaxRetries: 5,
};

export const QOD = {
  profile: "teknofest2026",
  scope: "0.0.0.0/0",
};

/** Puan tablosu — ScoreStrip ve trace ozetleri bunu kullanir. */
export const SCORING = {
  numberVerification: 5,
  qualityOnDemand: 5,
};

/**
 * Yayin sunucusu (sartname 4.3).
 *
 * Final gunu farkli bir video yayinlanacak ve yalnizca YOL degisecek; host ayni
 * CDN'de kaliyor. Bu yuzden ikisi ayri: host sabit, yol ana ekrandan giriliyor
 * (bkz. StreamSourceContext).
 */
export const STREAM = {
  host: "https://teknofest-arge-turkcell.ercdn.net",
  /** Faz 2 videosunun yolu — fine-tune icin verilen adres. */
  defaultPath: "hls/4/pZ/faz2/faz2.smil/playlist.m3u8",
};

/**
 * Bant genisligi olcumu ve rendition karari.
 *
 * Sartname 4.2: "Mobil uygulamanin streaming sunucusuna baglanip anlik bant
 * genisligine en uygun videoyu stream etmesi gerekmektedir. QoD basarisiz olur
 * ve dusuk bant genisliginde kalinirken yuksek cozunurluklu videoyu indirmeye
 * calisilirsa streaming'e ayrilan sure yetmeyecegi icin canli demo asamasi
 * basarisiz olacaktir."
 *
 * Bu yuzden karar tahminle degil olcumle veriliyor: once kisa bir hiz olcumu,
 * sonra indirme boyunca surekli izleme.
 */
export const BANDWIDTH = {
  /** Olcum penceresi: bu kadar bayt VE bu kadar sure birikmeden karar verilmez. */
  probeMinBytes: 400 * 1024,
  probeMinMs: 800,
  /** Yavas hatta bosuna beklememek icin olcumun ust siniri. */
  probeMaxMs: 6000,
  /** Indirme sirasinda tahmini bitis, sinirin bu oranini asarsa 240p'ye donulur. */
  abortRatio: 0.9,

  /**
   * Ana ekrandaki surekli ornekleme (QoD oncesi/sonrasi egrisi).
   *
   * Karar olcumunden kucuk tutuluyor: bu ornekler surekli alindigi icin birazdan
   * 113 MB indirecegimiz hattan calmamalari gerekiyor. Mutlak dogruluk yerine
   * TUTARLILIK onemli — onceki ve sonraki ornekler ayni yontemle alindigi
   * surece aradaki fark gercektir.
   */
  sampleMinBytes: 192 * 1024,
  sampleMinMs: 250,
  sampleMaxMs: 3000,
  /**
   * Iki ornek arasi bekleme. Kisa tutuldu: egri sik guncellensin ve QoD'nin
   * etkisi acildigi anda gorunsun. Bedeli mobil veri — hizli hatta ornek basina
   * ~0.9 MB, dakikada ~27 MB.
   */
  sampleIntervalMs: 2000,
  /** Grafikte tutulan ornek sayisi. */
  sampleWindow: 32,
  /**
   * Ekranda "1080p'ye yeter" esigi (Mbps). Yalnizca renk ve etiket icindir;
   * gercek karar o anki videonun olculen boyutuna gore verilir.
   */
  displayHighThresholdMbps: 5,
};

/**
 * Adaptif oynatici rendition tanimlari.
 * Degerler playlist'ten olculen gercek buyukluklerdir:
 * video 113.9 sn — 1080p ~110 MB, 240p ~3.6 MB.
 */
export const RENDITIONS = {
  // codec degerleri playlist'teki CODECS niteliginden: avc1.640028 = H.264 High,
  // avc1.424015 = H.264 Baseline, mp4a.40.2 = AAC-LC.
  high: { label: "1080p", resolution: "1920×1080", bitrate: "9.2 Mbps", codec: "H.264 · AAC", tone: "success" },
  low: { label: "240p", resolution: "426×240", bitrate: "0.29 Mbps", codec: "H.264 · AAC", tone: "warning" },
};
