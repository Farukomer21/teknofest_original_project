import { ApiError } from "./httpClient";
import { QOD } from "../utils/constants";

/**
 * Backend ayakta olmadan (veya sahne provasinda) calisan taklit katman.
 * Ayni imzalari doner; sonuclari `scenario` belirler, boylece her hata ekrani
 * jurili demoda tiklanarak gosterilebilir.
 *
 * Hata secili oldugunda ilgili adim YALNIZCA BİR KEZ basarisiz olur: yarismaci
 * "tekrar dene" dedigde akis devam eder. Tasarim kurali boyle — hicbir hata
 * ekrani akisi kesmez. Senaryo her degistiginde hatalar yeniden kurulur.
 */
export function createDemoApi(getScenario) {
  const executions = new Map();
  let servedFailures = new Set();

  /** Secili senaryoda bu adim daha once basarisiz olduysa artik gecmesine izin ver. */
  const shouldFail = (key, failingValue) => {
    if (getScenario()[key] !== failingValue) return false;
    if (servedFailures.has(key)) return false;
    servedFailures.add(key);
    return true;
  };

  return {
    /** Senaryo degistiginde cagrilir; hatalar yeniden gosterilebilir olur. */
    resetFailures: () => {
      servedFailures = new Set();
    },

    health: () => delay(120, { status: "ok" }),

    /** Demo modda gercek bir konteyner yok; cagrilar sessizce basarili sayilir. */
    startInference: () => delay(200, { status: "PROCESSING" }),
    getLogs: () => delay(150, { lines: [], exitCode: null, image: "demo", status: "DONE" }),
    getImageInfo: () => delay(150, { image: "demo", sha256: null, error: "demo modunda imaj yok" }),

    startVerification: async (phoneNumber) => {
      await sleep(320);
      return {
        flowId: `f-${randomHex(4)}-teknofest`,
        correlationId: `${randomHex(4)}-${randomHex(4)}-${randomHex(4)}`,
        authorizeUrl: null, // demo modunda tarayici acilmaz
        phoneNumber,
      };
    },

    getVerificationStatus: async (flowId) => {
      await sleep(480);
      const verified = !shouldFail("numberVerification", "fail");
      return { flowId, status: "COMPLETED", devicePhoneNumberVerified: verified, error: null };
    },

    createQodSession: async (flowId, duration) => {
      await sleep(900);
      if (shouldFail("qod", "unavailable")) {
        throw new ApiError("Operatör bu hücrede hızlandırma kapasitesi ayıramadı.", {
          status: 409,
          code: "CAPACITY_UNAVAILABLE",
        });
      }
      return {
        sessionId: `qod-${randomHex(4)}-${randomHex(4)}`,
        qosStatus: "AVAILABLE",
        qosProfile: QOD.profile,
        duration,
        flowId,
      };
    },

    uploadVideo: async ({ onProgress }) => {
      const failAt = shouldFail("upload", "fail") ? 0.72 : null;

      for (let step = 1; step <= 25; step += 1) {
        const progress = step / 25;
        if (failAt && progress > failAt) {
          throw new ApiError("Backend 30 saniyedir yanıt vermiyor.", { status: 408, code: "UP-408" });
        }
        onProgress?.(progress);
        await sleep(120);
      }

      const executionId = `x-${randomHex(6)}`;
      executions.set(executionId, { startedAt: Date.now() });
      return { executionId, status: "PROCESSING" };
    },

    getResults: async (executionId) => {
      const execution = executions.get(executionId);
      await sleep(200);
      if (!execution) throw new ApiError("execution bulunamadı", { status: 404, code: "NOT_FOUND" });

      // Inference en az birkac saniye surer; PROCESSING ekrani gorunur olsun.
      const elapsed = (Date.now() - execution.startedAt) / 1000;
      if (elapsed < 6) return { executionId, status: "PROCESSING" };

      if (shouldFail("ai", "fail")) {
        return {
          executionId,
          status: "FAILED",
          error: { code: "AI-500", message: "container exit code 137 (OOM)" },
        };
      }
      return { executionId, status: "DONE", result: DEMO_RESULT };
    },
  };
}

/** AI konteynerinin urettigi results.json ornegi (tasarim: 05.1 DONE). */
export const DEMO_RESULT = {
  status: "DONE",
  vehicle: { type: "van", typeLabel: "Kamyonet", plate: "34 ABC 123", color: "white", colorLabel: "Beyaz", conf: 0.94 },
  detections: [
    { at: "00:12", label: "Yaya geçişi", conf: 0.91 },
    { at: "00:47", label: "Şerit ihlali", conf: 0.88 },
    { at: "01:33", label: "Ani fren", conf: 0.72 },
    { at: "02:05", label: "Yakın takip", conf: 0.86 },
  ],
  detectionCount: 14,
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const delay = (ms, value) => sleep(ms).then(() => value);
const randomHex = (length) =>
  Math.random()
    .toString(16)
    .slice(2, 2 + length);
