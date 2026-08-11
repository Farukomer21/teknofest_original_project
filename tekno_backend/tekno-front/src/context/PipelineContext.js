import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";

import { useApi } from "./ScenarioContext";
import { useStream } from "./StreamContext";
import { useTrace } from "./TraceContext";
import { useInterval } from "../hooks/useInterval";
import { CHUNK_SIZE } from "../services/chunkUploader";
import { RULES } from "../utils/constants";

/**
 * Backend'e yukleme (04.x) ve AI sonucu (05.x) tek hat olarak yonetilir:
 * yukleme executionId uretir, sonuc sorgusu ayni id uzerinden yapilir.
 */
const PipelineContext = createContext(null);

const INITIAL_UPLOAD = {
  status: "IDLE", // IDLE | UPLOADING | FAILED | DONE
  progress: 0,
  executionId: null,
  error: null,
  retries: 0,
  resumable: false,
};

const INITIAL_AI = {
  status: "IDLE", // IDLE | PROCESSING | DONE | FAILED
  result: null,
  error: null,
  elapsed: 0,
  attempt: 0,
  /** Backend'in bildirdigi gercek baslama zamani (ISO). */
  startedAt: null,
  /**
   * results.json imzasi. `md5` kompakt (tek satir, bosluksuz) hale gore —
   * bize verilen bicim kurallari bunu tarif ediyor. `fileMd5` ham dosyanin.
   */
  fingerprint: null,
};



/** /health yoklama araligi ve pencere. */
const HEALTH_INTERVAL_MS = 5000;
const HEALTH_WINDOW = 12;
/** Bunun uzerindeki gecikme "yavas" sayilir (cubuk sari olur). */
const SLOW_HEALTH_MS = 800;
/** Grafik olcegi: 1500 ms ve ustu tam yukseklik. */
const HEALTH_SCALE_MS = 1500;

/** Gecikmeyi 0..1 cubuk yuksekligine cevirir. */
const latencyToBar = (ms) => Math.min(1, Math.max(0.08, ms / HEALTH_SCALE_MS));

/**
 * Gercek dilim sayisi: dosya boyutu / dilim boyutu (chunkUploader'da 4 MB).
 * Onceden "120" yaziliydi; 119 MB'lik kayit icin gercek sayi 30 civari.
 */
function chunkProgress(sizeMb, progress) {
  const total = Math.max(1, Math.ceil((sizeMb * 1048576) / CHUNK_SIZE));
  return `${Math.min(total, Math.round(progress * total))}/${total}`;
}

/**
 * Yukleme hattinin adimlari. Etiketler gercek uclarla eslesiyor — onceden
 * "/ingest" gibi var olmayan adresler yaziliydi.
 */
export const UPLOAD_STAGES = [
  { key: "download", label: "HLS rendition indirildi" },
  { key: "multipart", label: "Parçalı yükleme → /api/video/upload" },
  { key: "remux", label: "video.mp4 üretiliyor (ffmpeg -c copy)" },
  { key: "ready", label: "AI konteyneri tetiklendi (202)" },
];

export function PipelineProvider({ children }) {
  const api = useApi();
  const { capture, captureId } = useStream();
  const { addTrace } = useTrace();

  const [upload, setUpload] = useState(INITIAL_UPLOAD);
  const [ai, setAi] = useState(INITIAL_AI);
  /**
   * Gercek /health olcumleri: [{ value, ok }] — value gecikmenin olcege
   * oranlanmis hali, ok ise istegin sonucu. Sabit dizi yok.
   */
  const [health, setHealth] = useState([]);
  const [backendReachable, setBackendReachable] = useState(null);
  // Iptal jetonu nesne olarak tutulur: parcali yukleyici de ayni referansi
  // okuyup dilimler arasinda iptali gorebilsin diye.
  const cancelled = useRef({ cancelled: false });

  const isProcessing = ai.status === "PROCESSING";

  // Yeni kayit baslayinca hat sifirlanir. Aksi halde upload.status "DONE"
  // kaldigi icin UploadScreen yeni yuklemeyi baslatmaz ve dogrudan bir onceki
  // kaydin AI sonucunu gosterir.
  const seenCaptureId = useRef(captureId);
  useEffect(() => {
    if (captureId === seenCaptureId.current) return;
    seenCaptureId.current = captureId;
    cancelled.current.cancelled = true; // varsa suren yuklemeyi birak
    setUpload(INITIAL_UPLOAD);
    setAi(INITIAL_AI);
  }, [captureId]);

  // Inference sayaci: 10 dakikalik siniri ekranda gorunur kilar.
  useInterval(
    () => setAi((current) => ({ ...current, elapsed: Math.min(current.elapsed + 1, RULES.inferenceLimitSeconds) })),
    isProcessing ? 1000 : null
  );

  /**
   * Gercek backend saglik yoklamasi.
   *
   * Onceden bu kart sabit dizilerle cizilip `reachable={false}` yaziyordu —
   * backend ayaktayken ekranda UNREACHABLE goruluyordu. Simdi /health'e istek
   * atiliyor, cubuklar gecikmeden turetiliyor.
   */
  const checkHealth = useCallback(async () => {
    const startedAt = Date.now();
    try {
      await api.health();
      const ms = Date.now() - startedAt;
      setBackendReachable(true);
      setHealth((current) =>
        [...current, { value: latencyToBar(ms), ok: ms < SLOW_HEALTH_MS ? true : "warn", ms }].slice(-HEALTH_WINDOW)
      );
    } catch {
      setBackendReachable(false);
      setHealth((current) => [...current, { value: 1, ok: false, ms: null }].slice(-HEALTH_WINDOW));
    }
  }, [api]);

  // Yukleme ekraninda acikken periyodik yoklama; ilk olcum hemen alinir.
  useInterval(checkHealth, HEALTH_INTERVAL_MS);

  // Sonuc hazir oldugunda ekran kendiliginden guncellensin diye polling.
  useInterval(
    () => {
      refreshResults();
    },
    isProcessing && upload.executionId ? RULES.resultPollIntervalMs : null
  );

  /**
   * Inference'i baslat.
   *
   * Backend `processUpload` sonunda inference'i kendiliginden baslatmiyor;
   * remux bitince "READY" olup bekliyor. Bu aksiyon POST /api/video/infer/:id
   * cagirarak konteyneri calistiriyor.
   */
  const startInference = useCallback(async (executionIdArg) => {
    const executionId = executionIdArg ?? upload.executionId;
    if (!executionId) return;
    setAi({ ...INITIAL_AI, status: "PROCESSING", attempt: 1 });
    try {
      await api.startInference(executionId);
      addTrace({ label: "POST /api/video/infer", code: "202", status: "success", meta: "konteyner tetiklendi" });
    } catch (error) {
      setAi((current) => ({
        ...current,
        status: "FAILED",
        error: {
          code: error.code || `AI-${error.status || 500}`,
          detail: error.details?.message || error.message,
          title: "Inference başlatılamadı",
          message: "Backend konteyneri tetikleyemedi. Tekrar deneyebilirsiniz.",
        },
      }));
      addTrace({ label: "POST /api/video/infer", code: String(error.status || 500), status: "error", meta: error.code });
    }
  }, [api, addTrace, upload.executionId]);

  const startUpload = useCallback(
    async ({ resume = false } = {}) => {
      cancelled.current = { cancelled: false };
      setUpload((current) => ({
        ...INITIAL_UPLOAD,
        status: "UPLOADING",
        progress: resume ? current.progress : 0,
        retries: resume ? current.retries + 1 : 0,
      }));

      try {
        const response = await api.uploadVideo({
          uri: capture.uri,
          name: capture.fileName,
          onProgress: (progress) => {
            if (!cancelled.current.cancelled) setUpload((current) => ({ ...current, progress }));
          },
          // Parcali yukleyici dilimler arasinda bu jetonu okuyup durabilsin.
          cancelToken: cancelled.current,
        });

        if (cancelled.current.cancelled) return;

        setUpload((current) => ({ ...current, status: "DONE", progress: 1, executionId: response.executionId }));
        addTrace({
          label: "POST /api/video/upload",
          code: "202",
          status: "success",
          meta: `${capture.sizeMb} MB · remux bekleniyor`,
        });

        /**
         * Inference BURADA BASLATILMIYOR.
         *
         * Yukleme bitiyor, MP4 hazir oluyor ve akis duruyor; konteyneri
         * kullanici "AI analizini baslat" dugmesiyle tetikliyor (startInference).
         * Sebep: sartname 1.4'un 5 dakikalik penceresi kayit + MP4 disa aktarma
         * icin; inference'in ayri 10 dakikalik butcesi var (1.5). Tetiklemeyi
         * kullaniciya birakmak sahnede kontrolu de elde tutuyor.
         *
         * Not: hakemlere gidecek MP4 VM'de duruyor, Lifebox'a laptoptan
         * yukleniyor (GET /api/video/latest/mp4).
         */
      } catch (error) {
        if (cancelled.current.cancelled) return;
        setUpload((current) => ({
          ...current,
          status: "FAILED",
          resumable: true,
          error: {
            code: error.code === "UP-408" ? "UP-408" : `UP-${error.status || 500}`,
            detail: `dilim ${chunkProgress(capture.sizeMb, current.progress)} · deneme ${current.retries + 1}/${RULES.uploadMaxRetries}`,
            title: "Yükleme yarıda kaldı",
            // Not: gercek bir "resume" yok — yeniden deneme bastan yukler.
            // Mesaj bunu dogru yansitmali ki sahnede yanlis beklenti olusmasin.
            message: "Bağlantı koptu. Kayıt cihazda duruyor, yeniden deneyebilirsiniz.",
          },
        }));
        addTrace({ label: "POST /ingest", code: String(error.status || 408), status: "error", meta: "chunk timeout" });
      }
    },
    [api, addTrace, capture]
  );



  const cancelUpload = useCallback(() => {
    cancelled.current.cancelled = true;
    setUpload(INITIAL_UPLOAD);
    addTrace({ label: "upload.cancel", code: "—", status: "info", meta: "kullanıcı iptal etti" });
  }, [addTrace]);

  const refreshResults = useCallback(async () => {
    if (!upload.executionId) return;
    try {
      const response = await api.getResults(upload.executionId);
      if (response.status === "DONE") {
        setAi((current) => ({
          ...current,
          status: "DONE",
          result: response.result,
          startedAt: response.startedAt,
          fingerprint: response.md5
            ? {
                md5: response.md5,
                fileMd5: response.fileMd5,
                compactBytes: response.compactBytes,
                fileBytes: response.fileBytes,
                fileIsCompact: response.fileIsCompact,
              }
            : null,
        }));
        addTrace({ label: "GET /results.json", code: "200", status: "success", meta: "DONE" });
      } else if (response.status === "FAILED") {
        setAi((current) => ({
          ...current,
          status: "FAILED",
          startedAt: response.startedAt,
          error: {
            code: response.error?.code || "AI-500",
            detail: response.error?.message || "container exited",
            title: "Inference tamamlanamadı",
            message: "AI konteyneri sonucu yazamadan sonlandı. Video backend'de duruyor, yeniden tetikleyebilirsiniz.",
          },
        }));
        addTrace({ label: "GET /results.json", code: "500", status: "error", meta: response.error?.code || "AI-500" });
      }
    } catch (error) {
      addTrace({ label: "GET /results.json", code: String(error.status || 502), status: "error", meta: error.code });
    }
  }, [api, addTrace, upload.executionId]);

  /**
   * Inference'i gercekten yeniden tetikler.
   *
   * Onceden yalnizca ekrani PROCESSING yapip atilmayan bir istegi iz kaydina
   * yaziyordu; sonsuza kadar "isliyor" gorunuyordu. Artik backend'de
   * POST /api/video/retry/:executionId var ve konteyner tekrar calisiyor.
   */
  /** Yeniden deneme: ayni uc, yalnizca deneme sayaci artar. */
  const retryInference = useCallback(async () => {
    const attempt = ai.attempt + 1;
    await startInference();
    setAi((current) => (current.status === "PROCESSING" ? { ...current, attempt } : current));
  }, [ai.attempt, startInference]);

  const reset = useCallback(() => {
    setUpload(INITIAL_UPLOAD);
    setAi(INITIAL_AI);
  }, []);

  const value = useMemo(
    () => ({
      upload,
      ai,
      health,
      backendReachable,
      stages: UPLOAD_STAGES,
      /** Ilerlemeye gore hangi adimin aktif oldugunu turetir. */
      stageIndex: deriveStageIndex(upload),
      startInference,
      startUpload,
      resumeUpload: () => startUpload({ resume: true }),
      restartUpload: () => startUpload({ resume: false }),
      cancelUpload,
      refreshResults,
      retryInference,
      reset,
    }),
    [upload, ai, health, backendReachable, startInference, startUpload, cancelUpload, refreshResults, retryInference, reset]
  );

  return <PipelineContext.Provider value={value}>{children}</PipelineContext.Provider>;
}

export function usePipeline() {
  const context = useContext(PipelineContext);
  if (!context) throw new Error("usePipeline, PipelineProvider icinde kullanilmali");
  return context;
}

function deriveStageIndex(upload) {
  if (upload.status === "DONE") return UPLOAD_STAGES.length;
  if (upload.status === "UPLOADING") return upload.progress > 0.9 ? 2 : 1;
  return 0;
}

