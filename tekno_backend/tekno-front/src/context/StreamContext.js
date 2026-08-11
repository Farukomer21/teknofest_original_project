import { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";

import { useQod } from "./QodContext";
import { useScenario } from "./ScenarioContext";
import { useStreamSource } from "./StreamSourceContext";
import { useTrace } from "./TraceContext";
import { useInterval } from "../hooks/useInterval";
import { clearCaptures, recordStream } from "../services/hlsRecorder";
import { RENDITIONS, RULES } from "../utils/constants";

/**
 * Adaptif yayin + kayit (tasarim: 03.x).
 *
 * live modda gercek kayit yapilir: `hlsRecorder` playlist'i cozup segmentleri
 * indirir ve tek dosyada birlestirir. demo modda ayni ekranlar zamanlayiciyla
 * taklit edilir (sahne provasi icin).
 *
 * Rendition karari olculen bant genisligine gore verilir (sartname 4.2).
 * QoD durumu karari tek basina belirlemez; yalnizca guvenlik payini degistirir
 * ve senaryo ayari "degraded/drop" ise 240p zorlanir.
 */
const StreamContext = createContext(null);

const INITIAL_RECORDING = {
  status: "IDLE", // IDLE | RECORDING | STOPPED | INTERRUPTED
  elapsed: 0,
  fileName: null,
  error: null,
};

const INITIAL_PROGRESS = {
  segmentsDone: 0,
  segmentsTotal: 0,
  bytes: 0,
  /** O partinin gercek indirme hizi (kumulatif ortalama degil). */
  mbps: 0,
  /** Kayit boyunca olculen tum parti hizlari — grafigi bu besler. */
  speeds: [],
  /** Beklenen olcum sayisi; grafik bos yuvalari bastan gosterebilsin. */
  batchesTotal: 0,
};

/** Olcum sonucu: karar verilene kadar null. */
const INITIAL_BANDWIDTH = null;

export function StreamProvider({ children }) {
  const { isActive: qodActive, pauseSampling, resumeSampling } = useQod();
  const { scenario } = useScenario();
  const { masterUrl } = useStreamSource();
  const { addTrace } = useTrace();

  const [recording, setRecording] = useState(INITIAL_RECORDING);
  const [degradedAcknowledged, setDegradedAcknowledged] = useState(false);
  const [captureUri, setCaptureUri] = useState(null);
  const [progress, setProgress] = useState(INITIAL_PROGRESS);
  const [capturedRendition, setCapturedRendition] = useState(null);
  /** Olculen hiz ve rendition gerekcesi — ekranda gorunur, tahmin degil. */
  const [bandwidth, setBandwidth] = useState(INITIAL_BANDWIDTH);
  /** Her yeni kayitta artar; yukleme hatti bunu gorup kendini sifirlar. */
  const [captureId, setCaptureId] = useState(0);

  const cancelRef = useRef({ cancelled: false });

  const isLive = scenario.apiMode === "live";
  /** Senaryo ayariyla 240p'yi elle zorlama (test/prova) — yarisma akisinda kapali. */
  const forceLow = scenario.stream === "degraded" || scenario.stream === "drop";

  /**
   * Rendition karari: QoD onaylandiysa 1080p, aksi halde 240p.
   *
   * Sartname 4.1 iki rendition'i "QoD kullanimindan dogacak bant genisligi
   * farklarini simule etmek icin" tanimliyor; 4.2 de QoD basarisizligini dusuk
   * bantla esliyor. Karar olcume birakilmaz — ölçüm yalnizca ekranda oneri
   * olarak gorunur (BandwidthCard).
   */
  const renditionKey = qodActive && !forceLow ? "high" : "low";
  const rendition = RENDITIONS[renditionKey];

  const isRecording = recording.status === "RECORDING";

  // Gecen sure sayaci: her iki modda da ekranda akar.
  // demo modda ayrica kayit sonunu ve kesinti senaryosunu bu sayac tetikler.
  useInterval(
    () => {
      setRecording((current) => {
        const elapsed = current.elapsed + 1;

        if (elapsed >= RULES.recordingLimitSeconds) {
          cancelRef.current.cancelled = true;
          addTrace({ label: "recorder.stop", code: "auto", status: "info", meta: "5 dk limiti · otomatik dışa aktarım" });
          return { ...current, status: isLive ? current.status : "STOPPED", elapsed: RULES.recordingLimitSeconds };
        }

        if (isLive) return { ...current, elapsed };

        // --- yalnizca demo modu ---
        if (scenario.stream === "drop" && elapsed >= DROP_AT_SECONDS) {
          addTrace({ label: "HLS segment", code: "504", status: "error", meta: "segment timeout ×3" });
          return { ...current, status: "INTERRUPTED", elapsed, error: STREAM_DROPPED };
        }
        if (elapsed >= DEMO_CAPTURE_SECONDS) {
          return { ...current, status: "STOPPED", elapsed };
        }
        return { ...current, elapsed };
      });
    },
    isRecording ? 1000 : null
  );

  /** "Teknofest Start" — yayini ac ve kaydi baslat. */
  const startSession = useCallback(async () => {
    setDegradedAcknowledged(false);
    setProgress(INITIAL_PROGRESS);
    setCaptureUri(null);
    setCapturedRendition(null);
    setBandwidth(INITIAL_BANDWIDTH);
    setCaptureId((n) => n + 1);
    // Once suren kaydi durdur: aksi halde eski indirme jetonu hic iptal edilmez
    // ve iki indirme ayni hatti paylasarak ikisini de yavaslatir.
    cancelRef.current.cancelled = true;
    cancelRef.current = { cancelled: false };

    setRecording({ ...INITIAL_RECORDING, status: "RECORDING", fileName: buildFileName() });
    addTrace({
      label: "HLS playlist.m3u8",
      code: renditionKey === "high" ? "1080p" : "240p",
      status: "info",
      meta: qodActive ? "QoD oturumu açık → yüksek rendition" : "QoD yok → düşük rendition",
    });

    if (!isLive) {
      setBandwidth({ renditionKey, mbps: renditionKey === "high" ? 24 : 0.9, reason: "DEMO" });
      return;
    }

    // Ana ekrandaki ornekleme dursun: 113 MB indirecegimiz hattan calmasin.
    pauseSampling();

    try {
      const result = await recordStream({
        masterUrl,
        rendition: renditionKey,
        limitSeconds: RULES.recordingLimitSeconds,
        cancelToken: cancelRef.current,
        onProgress: ({ segmentsDone, segmentsTotal, batchesTotal, bytes, mbps }) =>
          setProgress((current) => ({
            segmentsDone,
            segmentsTotal,
            batchesTotal,
            bytes,
            mbps,
            speeds: mbps > 0 ? [...current.speeds, mbps] : current.speeds,
          })),
        onDecision: (decision) => {
          const key = decision.rendition?.label === RENDITIONS.high.label ? "high" : "low";
          setBandwidth({ renditionKey: key, mbps: decision.mbps ?? 0, reason: decision.reason });
          addTrace(traceForDecision(decision, key));
        },
      });

      setCaptureUri(result.uri);
      setCapturedRendition(result.rendition);
      setRecording((current) => ({
        ...current,
        status: "STOPPED",
        fileName: result.uri.split("/").pop(),
      }));
      addTrace({
        label: "recorder.export",
        code: result.truncated ? "partial" : "ok",
        status: result.truncated ? "info" : "success",
        meta: `${result.rendition.label} · ${result.segmentsDone}/${result.segmentsTotal} segment · ${toMb(result.sizeBytes)} MB`,
      });
    } catch (error) {
      addTrace({ label: "recorder", code: "error", status: "error", meta: error.message });
      setRecording((current) => ({
        ...current,
        status: "INTERRUPTED",
        error: { ...STREAM_DROPPED, detail: error.message },
      }));
    } finally {
      resumeSampling();
    }
  }, [addTrace, isLive, pauseSampling, qodActive, renditionKey, resumeSampling]);

  /** "Kaydı durdur ve dışa aktar" — elde olan parca ile kapan. */
  const stopRecording = useCallback(() => {
    cancelRef.current.cancelled = true;
    if (!isLive) {
      setRecording((current) => ({ ...current, status: "STOPPED" }));
      addTrace({ label: "recorder.export", code: "mp4", status: "success", meta: "kayıt dışa aktarıldı" });
    }
    // live modda recordStream cancelToken'i gorup kendisi kapanir; startSession
    // icindeki devam blogu durumu STOPPED'a gecirir.
  }, [addTrace, isLive]);

  const restartRecording = useCallback(() => {
    clearCaptures();
    startSession();
  }, [startSession]);

  /** 240p uyarisini kapatip kayda devam et. */
  const acknowledgeDegraded = useCallback(() => setDegradedAcknowledged(true), []);

  const reset = useCallback(() => {
    cancelRef.current.cancelled = true;
    clearCaptures();
    setRecording(INITIAL_RECORDING);
    setProgress(INITIAL_PROGRESS);
    setCaptureUri(null);
    setCapturedRendition(null);
    setBandwidth(INITIAL_BANDWIDTH);
  }, []);

  const capture = useMemo(
    () => ({
      fileName: recording.fileName ?? buildFileName(),
      durationSeconds: recording.elapsed,
      /** live: indirilen gercek bayt. demo: kaba tahmin (1080p ~0.96, 240p ~0.03 MB/sn). */
      sizeMb: isLive
        ? toMb(progress.bytes)
        : Math.round(recording.elapsed * (renditionKey === "high" ? 0.96 : 0.03)),
      rendition: capturedRendition?.label ?? rendition.label,
      /** Cihazdaki kayit dosyasinin yolu; yukleme adimi bunu kullanir. */
      uri: captureUri,
    }),
    [
      captureUri,
      capturedRendition,
      isLive,
      progress.bytes,
      recording.elapsed,
      recording.fileName,
      rendition.label,
      renditionKey,
    ]
  );

  const value = useMemo(
    () => ({
      recording,
      isRecording,
      rendition,
      renditionKey,
      capture,
      captureId,
      progress,
      /**
       * Olculen bant genisligi ve rendition gerekcesi.
       * `mbps` indirme boyunca guncellenir; karar oncesi olcum degeri, sonrasi
       * gercek indirme hizi.
       */
      bandwidth: bandwidth && { ...bandwidth, mbps: progress.mbps || bandwidth.mbps },
      /** Oynaticinin baglanacagi adres (VideoStage kullanir). */
      streamUrl: masterUrl,
      // Uyari yalnizca olcum sonucu 240p'ye dustugunde cikar; olcum bitmeden
      // "bant genisligi dustu" demek yaniltici olurdu.
      showDegradedNotice:
        bandwidth?.renditionKey === "low" && !degradedAcknowledged && recording.status !== "INTERRUPTED",
      segment: isLive
        ? { current: progress.segmentsDone, total: progress.segmentsTotal || 1 }
        : {
            current: Math.round((recording.elapsed / RULES.recordingLimitSeconds) * 300),
            total: 300,
          },
      remainingSeconds: Math.max(0, RULES.recordingLimitSeconds - recording.elapsed),
      startSession,
      stopRecording,
      restartRecording,
      acknowledgeDegraded,
      attachCaptureFile: setCaptureUri,
      reset,
    }),
    [
      recording,
      isRecording,
      rendition,
      renditionKey,
      capture,
      captureId,
      progress,
      bandwidth,
      isLive,
      degradedAcknowledged,
      startSession,
      stopRecording,
      restartRecording,
      acknowledgeDegraded,
      reset,
    ]
  );

  return <StreamContext.Provider value={value}>{children}</StreamContext.Provider>;
}

export function useStream() {
  const context = useContext(StreamContext);
  if (!context) throw new Error("useStream, StreamProvider icinde kullanilmali");
  return context;
}

/** demo modunda kaydin "bittigi" an — sahnede 2 dk beklenmesin diye kisa. */
const DEMO_CAPTURE_SECONDS = 18;

/**
 * Kesinti tetikleme ani (demo). Tasarimdaki ornek 03:12; sahnede uc dakika
 * beklenmesin diye tetikleyici 12. saniyede calisir.
 */
const DROP_AT_SECONDS = 12;

const STREAM_DROPPED = {
  code: "HLS-504",
  detail: "segment timeout ×3",
  title: "Stream bağlantısı koptu",
  message: "Kayıt kesildi. O ana kadar kaydedilen parça cihazda duruyor ve yüklenebilir.",
};

const toMb = (bytes) => Math.round((bytes / 1048576) * 10) / 10;

/** Rendition secimini gerekcesiyle iz kaydina yazar. */
function traceForDecision(decision, key) {
  if (decision.phase === "downgraded") {
    return {
      label: "recorder.safety",
      code: "240p",
      status: "info",
      meta: `${decision.mbps.toFixed(1)} Mbps · bu hızla ${decision.projectedFinishSeconds}s sürerdi (sınır ${decision.deadlineSeconds}s) · kayıt 240p ile yeniden alındı`,
    };
  }

  return {
    label: "rendition.select",
    code: key === "high" ? "1080p" : "240p",
    status: "info",
    meta: decision.reason === "QOD_ON" ? "QoD oturumu açık" : "QoD oturumu yok",
  };
}

function buildFileName() {
  const now = new Date();
  const pad = (value) => String(value).padStart(2, "0");
  return `capture_${pad(now.getHours())}${pad(now.getMinutes())}.ts`;
}
