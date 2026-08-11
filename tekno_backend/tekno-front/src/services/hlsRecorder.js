import { Directory, File, Paths } from "expo-file-system";

import { BANDWIDTH } from "../utils/constants";

/**
 * HLS kaydedici.
 *
 * Yayin sunucusundaki faz2 akisi VOD ve segmentleri MPEG-TS. Oynatici (expo-video)
 * yalnizca gosterir, diske yazmaz; bu yuzden kaydi biz segment segment indirip
 * birlestiriyoruz. Ortaya cikan dosya gecerli ve oynatilabilir bir TS akisidir;
 * gercek MP4 konteynerine cevirme isini backend `-c copy` ile aninda yapar
 * (bkz. backend /api/video/upload).
 *
 * Rendition secimi disaridan gelir: QoD onaylandiysa 1080p, aksi halde 240p
 * (sartname 4.1/4.2'nin kurdugu esleme). Olculen bant genisligi karar vermez —
 * ekranda oneri olarak gorunur, bkz. `bandwidthMonitor` ve BandwidthCard.
 *
 * Tek istisna: 1080p indirilirken hat 5 dakikaya sigmayacak kadar yavaslarsa
 * kayit 240p ile bastan alinir (`safetyDowngrade`). Tam basarisizligi onleyen
 * son care.
 */

const WORK_DIR_NAME = "hls-capture";
/**
 * Ayni anda kac segment cekilsin. Sirali indirmeye gore belirgin hizlanma saglar.
 * 4 secildi: hiz olcumu her parti sonunda uretildigi icin kucuk parti = daha sik
 * ornek (56 segment -> 14 olcum). Darbogaz hattin kendisi, baglanti sayisi degil;
 * 6'dan 4'e dusmek indirmeyi belirgin yavaslatmiyor.
 */
const CONCURRENCY = 4;

/** Rendition karari icin genis olcum penceresi. */
const DECISION_PROBE = {
  minBytes: BANDWIDTH.probeMinBytes,
  minMs: BANDWIDTH.probeMinMs,
  maxMs: BANDWIDTH.probeMaxMs,
};

/** Ana ekrandaki surekli ornekleme icin dar pencere (hattan az calar). */
export const SAMPLE_PROBE = {
  minBytes: BANDWIDTH.sampleMinBytes,
  minMs: BANDWIDTH.sampleMinMs,
  maxMs: BANDWIDTH.sampleMaxMs,
};

/** master playlist -> rendition listesi (yuksekten dusuge sirali). */
export async function fetchRenditions(masterUrl) {
  const text = await fetchText(masterUrl);
  const lines = text.split(/\r?\n/);
  const renditions = [];

  for (let i = 0; i < lines.length; i += 1) {
    if (!lines[i].startsWith("#EXT-X-STREAM-INF")) continue;
    const attrs = lines[i];
    const uri = lines[i + 1]?.trim();
    if (!uri) continue;

    renditions.push({
      bandwidth: Number(/BANDWIDTH=(\d+)/.exec(attrs)?.[1] ?? 0),
      resolution: /RESOLUTION=([\dx]+)/.exec(attrs)?.[1] ?? null,
      label: /NAME=([^,]+)/.exec(attrs)?.[1]?.replace(/"/g, "") ?? null,
      codecs: /CODECS="([^"]+)"/.exec(attrs)?.[1] ?? null,
      url: resolveUrl(masterUrl, uri),
    });
  }

  renditions.sort((a, b) => b.bandwidth - a.bandwidth);
  if (!renditions.length) throw new Error("Master playlist'te rendition bulunamadi");
  return renditions;
}

/**
 * Gercek indirme hizini olcer (bit/sn).
 *
 * Verilen segmenti cekmeye baslar ve yeterli ornek birikince yarida keser —
 * amac dosyayi almak degil, hattin ne verdigini gormek. Olcum ilk veri
 * geldikten sonra baslar; boylece DNS/TLS el sikismasi hiza yansimaz.
 *
 * `profile` ile iki farkli amac ayrilir: rendition karari icin genis pencere
 * (varsayilan), ana ekrandaki surekli ornekleme icin dar pencere.
 *
 * @param {string} url
 * @param {{minBytes:number, minMs:number, maxMs:number}} [profile]
 * @returns {Promise<{bps:number, bytes:number, seconds:number, ok:boolean}>}
 */
export function measureThroughput(url, profile = DECISION_PROBE) {
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    const sentAt = Date.now();

    let firstAt = 0; // ilk veri anı — olcum penceresinin baslangici
    let firstBytes = 0;
    let lastAt = 0;
    let lastBytes = 0;
    let settled = false;

    const finish = (ok) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        xhr.abort();
      } catch {
        // abort sonrasi olay tetiklenebilir; onemli degil.
      }

      // Tercih: ilk bayt sonrasi pencere. Tek ornek geldiyse (RN bazi
      // durumlarda tek progress olayi verir) gonderimden itibaren olc —
      // el sikismasi dahil oldugu icin bir miktar dusuk cikar, yani guvenli taraf.
      const windowed = lastAt > firstAt && lastBytes > firstBytes;
      const seconds = windowed ? (lastAt - firstAt) / 1000 : (Date.now() - sentAt) / 1000;
      const bytes = windowed ? lastBytes - firstBytes : lastBytes;

      resolve({
        bps: seconds > 0 && bytes > 0 ? (bytes * 8) / seconds : 0,
        bytes,
        seconds,
        ok: ok && bytes > 0,
      });
    };

    const timer = setTimeout(() => finish(true), profile.maxMs);

    xhr.open("GET", url);
    xhr.responseType = "arraybuffer";

    xhr.onprogress = (event) => {
      const now = Date.now();
      const loaded = event.loaded ?? 0;
      if (!firstAt) {
        firstAt = now;
        firstBytes = loaded;
      }
      lastAt = now;
      lastBytes = loaded;

      // Yeterince ornek birikti: daha fazla indirmenin anlami yok.
      if (lastBytes - firstBytes >= profile.minBytes && now - firstAt >= profile.minMs) {
        finish(true);
      }
    };
    // Segment olcum penceresi dolmadan bittiyse elimizdekiyle karar veririz.
    xhr.onload = () => {
      const total = xhr.response?.byteLength ?? lastBytes;
      if (total > lastBytes) {
        lastAt = Date.now();
        lastBytes = total;
      }
      finish(true);
    };
    xhr.onerror = () => finish(false);
    xhr.ontimeout = () => finish(false);

    xhr.send();
  });
}

/**
 * Ornekleme icin segment URL listesi.
 *
 * Yuksek rendition seciliyor: segmentleri buyuk oldugu icin hat kisa surede
 * doluyor ve olcum gercekci cikiyor. Dusuk rendition'in ~90 KB'lik segmentleri
 * hizli hatta gecikmenin altinda kalir ve hizi oldugundan dusuk gosterir.
 */
export async function fetchProbeTargets(masterUrl) {
  const renditions = await fetchRenditions(masterUrl);
  const { segments } = await fetchSegments(renditions[0].url);
  return segments;
}

/** variant playlist -> segment URL listesi + toplam sure. */
async function fetchSegments(variantUrl) {
  const text = await fetchText(variantUrl);
  const lines = text.split(/\r?\n/);
  const segments = [];
  let duration = 0;
  let pending = null;

  for (const raw of lines) {
    const line = raw.trim();
    if (line.startsWith("#EXTINF:")) {
      pending = parseFloat(line.slice(8));
    } else if (line && !line.startsWith("#")) {
      segments.push(resolveUrl(variantUrl, line));
      duration += pending ?? 0;
      pending = null;
    }
  }

  if (!segments.length) throw new Error("Playlist'te segment bulunamadi");
  return { segments, duration };
}

/**
 * Akisi kaydeder.
 *
 * Rendition SECIMI disaridan gelir — sartname 4.1/4.2'nin kurdugu esleme:
 * QoD onaylandiysa 1080p, onaylanmadiysa 240p. Olcume ya da rastlantiya
 * birakilmaz.
 *
 * `safetyDowngrade` acikken (varsayilan) tek bir istisna vardir: 1080p
 * indirilirken hat, videoyu 5 dakikaya sigdiramayacak kadar yavaslarsa kayit
 * 240p ile bastan alinir. Bu bir "karar degistirme" degil, tam basarisizligi
 * onleyen son care — sartname 4.2 zaten bu senaryoyu "canli demo asamasi
 * basarisiz olacaktir" diye tarifliyor. Kapatmak icin false gecin.
 *
 * @param {object}   opts
 * @param {string}   opts.masterUrl         faz2 playlist.m3u8
 * @param {"high"|"low"} opts.rendition     indirilecek rendition (QoD belirler)
 * @param {boolean}  opts.safetyDowngrade   sure yetmezse 240p'ye don (varsayilan true)
 * @param {number}   opts.limitSeconds      ust sinir (sartname: 300)
 * @param {function} opts.onProgress        ({ ratio, segmentsDone, segmentsTotal, bytes, elapsed, mbps })
 * @param {function} opts.onDecision        ({ phase, rendition, reason, ... })
 * @param {object}   opts.cancelToken       { cancelled: boolean }
 * @returns {Promise<{uri, sizeBytes, durationSeconds, rendition, downgraded, ...}>}
 */
export async function recordStream({
  masterUrl,
  rendition: choice = "high",
  safetyDowngrade = true,
  limitSeconds = 300,
  onProgress,
  onDecision,
  cancelToken = { cancelled: false },
}) {
  const startedAt = Date.now();
  const elapsed = () => (Date.now() - startedAt) / 1000;

  const renditions = await fetchRenditions(masterUrl);
  const high = renditions[0];
  const low = renditions[renditions.length - 1];

  const selected = choice === "high" ? high : low;
  onDecision?.({ phase: "selected", rendition: selected, reason: choice === "high" ? "QOD_ON" : "QOD_OFF" });

  const workDir = prepareWorkDir();
  const playlists = new Map();
  const playlistFor = async (rendition) => {
    if (!playlists.has(rendition.url)) playlists.set(rendition.url, await fetchSegments(rendition.url));
    return playlists.get(rendition.url);
  };

  const runFor = async (rendition, allowDowngrade) => {
    const playlist = await playlistFor(rendition);
    return downloadRendition({
      workDir,
      rendition,
      playlist,
      limitSeconds,
      elapsed,
      cancelToken,
      onProgress,
      allowDowngrade,
      // "240p'ye donsek yetisir miyiz" sorusu bununla cevaplanir.
      lowBytesEstimate: (low.bandwidth / 8) * playlist.duration,
    });
  };

  let result = await runFor(selected, safetyDowngrade && selected === high);
  let downgraded = false;

  if (result.downgrade) {
    downgraded = true;
    onDecision?.({ phase: "downgraded", rendition: low, reason: "SAFETY_DOWNGRADE", ...result.projection });
    result = await runFor(low, false);
  }

  if (result.segmentsDone === 0) throw new Error("Hicbir segment indirilemedi");

  return {
    ...result,
    decisionReason: downgraded ? "SAFETY_DOWNGRADE" : choice === "high" ? "QOD_ON" : "QOD_OFF",
    downgraded,
  };
}

/**
 * Tek bir rendition'i indirip tek dosyada birlestirir.
 *
 * `allowDowngrade` acikken her partiden sonra gercek hiz ile bitis zamani
 * tahmin edilir; sure yetmeyecekse indirme birakilip { downgrade: true } doner.
 * Yarim dosya silinir — karisik cozunurluklu bir kayit uretmeyiz.
 */
async function downloadRendition({
  workDir,
  rendition,
  playlist,
  limitSeconds,
  elapsed,
  cancelToken,
  onProgress,
  allowDowngrade,
  lowBytesEstimate,
}) {
  const { segments, duration } = playlist;
  const output = new File(workDir, buildFileName(rendition));
  output.create();
  const handle = output.open();

  const beganAt = elapsed();
  /** Son partinin bittigi an — anlik hiz bundan hesaplanir. */
  let lastMark = beganAt;
  let bytes = 0;
  let done = 0;
  let truncated = false;
  let downgrade = null;

  try {
    // Parti parti indir (paralel), sirayla ekle. Boylece hem hizlanir hem
    // dosyadaki segment sirasi bozulmaz.
    for (let start = 0; start < segments.length; start += CONCURRENCY) {
      if (cancelToken.cancelled) {
        truncated = true;
        break;
      }
      // 5 dakika siniri: dolmadan once elimizdekiyle kapan.
      if (elapsed() >= limitSeconds) {
        truncated = true;
        break;
      }

      const batch = segments.slice(start, start + CONCURRENCY);
      const files = await Promise.all(
        batch.map((url, index) =>
          File.downloadFileAsync(url, new File(workDir, `part-${start + index}.ts`))
        )
      );

      let batchBytes = 0;
      for (const file of files) {
        // bytes() Promise doner — await sart, aksi halde writeBytes'a Promise gider.
        const data = await file.bytes();
        handle.writeBytes(data);
        bytes += data.byteLength;
        batchBytes += data.byteLength;
        file.delete();
        done += 1;
      }

      // Anlik hiz: yalnizca bu partinin baytlari / bu partinin suresi.
      // Kumulatif ortalama kullanilsa grafik duzlesir ve hizdaki dalgalanma
      // gorunmezdi — karsilastirma icin anlik deger gerekiyor.
      const now = elapsed();
      const batchSeconds = Math.max(now - lastMark, 0.001);
      lastMark = now;

      const totalSeconds = Math.max(now - beganAt, 0.001);
      /**
       * Kalan sureyi tahmin ederken KUMULATIF ortalama kullanilir, anlik hiz degil:
       * tek yavas parti yuzunden 240p'ye donmek istemiyoruz.
       */
      const averageBps = (bytes * 8) / totalSeconds;

      onProgress?.({
        ratio: done / segments.length,
        segmentsDone: done,
        segmentsTotal: segments.length,
        batchesTotal: Math.ceil(segments.length / CONCURRENCY),
        bytes,
        elapsed: now,
        /** Bu partinin hizi. */
        mbps: (batchBytes * 8) / batchSeconds / 1e6,
        /** Tur ortalamasi. */
        avgMbps: averageBps / 1e6,
        rendition,
      });

      if (allowDowngrade && done < segments.length) {
        downgrade = projectOvershoot({
          bytes,
          done,
          segments,
          bps: averageBps,
          elapsed,
          limitSeconds,
          lowBytesEstimate,
        });
        if (downgrade) break;
      }
    }
  } finally {
    handle.close();
  }

  if (downgrade) {
    output.delete();
    return { downgrade: true, projection: downgrade };
  }

  if (done === 0) {
    output.delete();
    return { segmentsDone: 0, segmentsTotal: segments.length };
  }

  return {
    uri: output.uri,
    sizeBytes: bytes,
    /** Indirilen segment oranina gore gercek kayit suresi. */
    durationSeconds: Math.round((done / segments.length) * duration),
    rendition,
    segmentsDone: done,
    segmentsTotal: segments.length,
    truncated,
  };
}

/**
 * Bu hizla devam edersek sure yetisir mi?
 *
 * Toplam boyut, o ana kadar inen segmentlerin ortalamasindan tahmin edilir —
 * playlist'teki BANDWIDTH degil, gercek veri. Yetismeyecekse ve 240p'ye donmek
 * hala sigiyorsa gerekcesiyle birlikte doner; aksi halde null (donmenin faydasi
 * yoksa elimizdekiyle devam etmek daha iyi).
 */
function projectOvershoot({ bytes, done, segments, bps, elapsed, limitSeconds, lowBytesEstimate }) {
  const deadline = limitSeconds * BANDWIDTH.abortRatio;
  const estimatedTotal = (bytes / done) * segments.length;
  const remainingSeconds = ((estimatedTotal - bytes) * 8) / bps;
  const finishAt = elapsed() + remainingSeconds;
  if (finishAt <= deadline) return null;

  // Bastan 240p indirmek sigmiyorsa donmek durumu kotulestirir.
  const lowSeconds = (lowBytesEstimate * 8) / bps;
  if (elapsed() + lowSeconds >= deadline) return null;

  return {
    mbps: bps / 1e6,
    projectedFinishSeconds: Math.round(finishAt),
    deadlineSeconds: Math.round(deadline),
    lowSeconds: Math.round(lowSeconds),
  };
}

/** Bos bir calisma klasoru: onceki kaydin artiklari kalmasin. */
function prepareWorkDir() {
  const workDir = new Directory(Paths.cache, WORK_DIR_NAME);
  if (workDir.exists) workDir.delete();
  workDir.create({ intermediates: true });
  return workDir;
}

/** Kayit klasorunu temizler (yeniden kayit / cikis). */
export function clearCaptures() {
  const workDir = new Directory(Paths.cache, WORK_DIR_NAME);
  if (workDir.exists) workDir.delete();
}

// --- yardimcilar ---------------------------------------------------------

async function fetchText(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Playlist alinamadi (${res.status}): ${url}`);
  return res.text();
}

/** Segment/variant yollari playlist'e gore goreli olabilir. */
function resolveUrl(baseUrl, relative) {
  if (/^https?:\/\//i.test(relative)) return relative;
  const base = baseUrl.slice(0, baseUrl.lastIndexOf("/") + 1);
  return base + relative;
}

function buildFileName(rendition) {
  const now = new Date();
  const pad = (v) => String(v).padStart(2, "0");
  const tag = rendition?.label ? `_${rendition.label}` : "";
  return `capture_${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}${tag}.ts`;
}
