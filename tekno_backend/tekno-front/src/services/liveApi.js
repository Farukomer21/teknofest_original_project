import { uploadInChunks } from "./chunkUploader";
import { ApiError, request, uploadFile } from "./httpClient";
import { RULES } from "../utils/constants";

/** "chunked" (varsayilan, resumable) | "single" (eski tek parca yol — yedek). */
const UPLOAD_MODE = process.env.EXPO_PUBLIC_UPLOAD_MODE || "chunked";

/**
 * Gercek backend (tekno_backend) ile konusan katman.
 * Endpoint'ler src/routes/{auth,qod,video}.js ile birebir eslesir.
 */
export const liveApi = {
  health: () => request("/health"),

  /** POST /api/auth/number-verification/start -> { flowId, correlationId, authorizeUrl } */
  startVerification: (phoneNumber) =>
    request("/api/auth/number-verification/start", { method: "POST", body: { phoneNumber } }),

  /** GET /api/auth/number-verification/status/:flowId */
  getVerificationStatus: (flowId) => request(`/api/auth/number-verification/status/${flowId}`),

  /** POST /api/qod/sessions -> Open Gateway QoD oturumu */
  createQodSession: (flowId, duration = RULES.qodDurationSeconds) =>
    request("/api/qod/sessions", { method: "POST", body: { flowId, duration } }),

  /** POST /api/video/upload (multipart) -> { executionId, status: "PROCESSING" } */
  /**
   * Kaydi backend'e yukler.
   *
   * Varsayilan yol parcali (resumable): baglanti koparsa kaldigi bayttan devam
   * eder. UPLOAD_MODE "single" yapilirsa eski tek parca multipart yoluna doner —
   * sahnede parcali yolda beklenmedik bir sey cikarsa yedek olarak durur.
   */
  uploadVideo: ({ uri, name = "capture.mp4", onProgress, cancelToken }) => {
    if (!uri) {
      throw new ApiError("Yüklenecek kayıt dosyası yok — önce yayını kaydedin.", {
        code: "NO_CAPTURE",
        status: 400,
      });
    }

    if (UPLOAD_MODE === "single") {
      const formData = new FormData();
      formData.append("video", { uri, name, type: "video/mp4" });
      return uploadFile("/api/video/upload", { formData, onProgress });
    }

    return uploadInChunks(uri, { onProgress, cancelToken });
  },

  /** GET /api/video/results/:executionId -> { status, result, error, startedAt } */
  getResults: async (executionId) => {
    const response = await request(`/api/video/results/${executionId}`);
    return { ...response, result: toViewModel(response.results) };
  },

  /**
   * POST /api/video/infer/:executionId -> konteyneri calistirir.
   * Ilk tetikleme ve yeniden deneme ayni uc: video.mp4 diskte durdugu icin
   * backend yalnizca konteyneri baslatiyor.
   */
  startInference: (executionId) => request(`/api/video/infer/${executionId}`, { method: "POST" }),

  /** GET /api/video/logs/:executionId -> konteynerin gercek stdout/stderr'i */
  getLogs: (executionId) => request(`/api/video/logs/${executionId}`),

  /**
   * GET /api/video/image -> AI imajinin SHA256 parmak izi.
   * Hakem inference oncesi bu degeri ibraz edilenle karsilastiriyor (sartname 1.5).
   */
  getImageInfo: () => request("/api/video/image"),
};

/**
 * results.json -> ekranin bekledigi bicim.
 *
 * AI konteyneri sartnamedeki semayi uretir (video_id / arac_bilgisi / tespitler);
 * ekranlar ise demo katmaniyla ayni gorunum modelini bekler. Donusum tek yerde
 * yapilir ki ekranlar hangi kaynaktan geldigini bilmesin.
 */
function toViewModel(results) {
  if (!results) return null;

  const vehicle = results.arac_bilgisi ?? {};
  const detections = Array.isArray(results.tespitler) ? results.tespitler : [];

  return {
    vehicle: {
      type: vehicle.tip ?? "",
      typeLabel: TYPE_LABELS[vehicle.tip] ?? vehicle.tip ?? "—",
      plate: vehicle.plaka?.trim() ? vehicle.plaka : "Plaka okunamadı",
      color: vehicle.renk ?? "",
      colorLabel: COLOR_LABELS[vehicle.renk] ?? vehicle.renk ?? "—",
      conf: Number(vehicle.confidence_score ?? 0),
    },
    detections: detections.map((d) => ({
      at: formatSeconds(d.zaman_saniye),
      label: `${LABELS[d.etiket] ?? d.etiket} · ${CATEGORIES[d.kategori] ?? d.kategori}`,
      conf: Number(d.confidence_score ?? 0),
    })),
    detectionCount: detections.length,
    /** Ham cikti — "Raw JSON" kartinda gosterilir. */
    raw: results,
  };
}

function formatSeconds(value) {
  const total = Math.max(0, Math.round(Number(value) || 0));
  const mm = String(Math.floor(total / 60)).padStart(2, "0");
  const ss = String(total % 60).padStart(2, "0");
  return `${mm}:${ss}`;
}

const TYPE_LABELS = { suv: "SUV", sedan: "Sedan", hatchback: "Hatchback", van: "Kamyonet", otobus: "Otobüs", kamyon: "Kamyon" };
const COLOR_LABELS = { siyah: "Siyah", beyaz: "Beyaz", gri: "Gri", kirmizi: "Kırmızı", mavi: "Mavi", yesil: "Yeşil", sari: "Sarı" };
const CATEGORIES = { sofor_eylemi: "şoför", yolcular: "yolcu", nesneler: "nesne" };
const LABELS = {
  esneme: "Esneme",
  telefonla_konusma: "Telefonla konuşma",
  emniyet_kemeri_ihlali: "Emniyet kemeri ihlali",
  su_icme: "Su içme",
  sigara_icme: "Sigara içme",
  arkaya_bakma: "Arkaya bakma",
  etrafa_bakinma: "Etrafa bakınma",
  slalom: "Slalom",
  teknocan: "Teknocan",
  bilgisayar: "Bilgisayar",
  arka_koltuk_1: "Arka koltuk 1",
  arka_koltuk_2: "Arka koltuk 2",
  on_koltuk: "Ön koltuk",
};
