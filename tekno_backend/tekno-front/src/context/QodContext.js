import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";

import { useAuth } from "./AuthContext";
import { useApi, useScenario } from "./ScenarioContext";
import { useStreamSource } from "./StreamSourceContext";
import { useTrace } from "./TraceContext";
import { useInterval } from "../hooks/useInterval";
import { createBandwidthMonitor } from "../services/bandwidthMonitor";
import { BANDWIDTH, QOD, RULES } from "../utils/constants";

/**
 * Quality on Demand oturumu (tasarim: 02.x).
 * Kural: QoD hatasi akisi durdurmaz, puan kaybi yoktur.
 *
 * Iki ayri kavram var, karistirilmamali:
 *   - `qod.qosStatus` : API'nin dondugu deger. Genellikle REQUESTED gelir;
 *     sebeke oturumu kurduktan sonra AVAILABLE olur. Turkcell'in surumunde
 *     `GET /sessions/{id}` bulunmadigi icin bu gecisi SORAMIYORUZ, o yuzden
 *     ekranda yanitta ne geldiyse o yazar — uydurmuyoruz.
 *   - `isActive`      : oturum acildi mi (sessionId var mi). Puan bunun uzerinden
 *     kazanilir (sartname 3.6), akisin geri kalani da buna bakar.
 *
 * QoD'nin gercekten bant acip acmadigi ise yalnizca OLCUMLE gorulebilir:
 * `samples` ana ekrandaki egriyi besler, `qodAt` oturumun acildigi ani isaretler.
 */
const QodContext = createContext(null);

const INITIAL = {
  status: "IDLE", // IDLE | REQUESTED | ACTIVE | UNAVAILABLE — uygulama ici akis durumu
  sessionId: null,
  /** API yanitindaki qosStatus — oldugu gibi. */
  qosStatus: null,
  qosProfile: null,
  duration: null,
  attempt: 0,
  error: null,
};

export function QodProvider({ children }) {
  const api = useApi();
  const { scenario } = useScenario();
  const { session, refreshSession } = useAuth();
  const { masterUrl } = useStreamSource();
  const { addTrace } = useTrace();

  const [qod, setQod] = useState(INITIAL);
  const [skipped, setSkipped] = useState(false);
  const [remaining, setRemaining] = useState(RULES.qodDurationSeconds);
  /** Gercek olcumler: [{ mbps, at }]. Uydurma dizi yok. */
  const [samples, setSamples] = useState([]);
  /** Oturumun acildigi an — grafikte dikey cizgi olarak isaretlenir. */
  const [qodAt, setQodAt] = useState(null);
  const pollTimer = useRef(null);
  const monitorRef = useRef(null);

  const isLive = scenario.apiMode === "live";
  /** Oturum acildi mi. Puan bunun uzerinden kazanilir, qosStatus'tan degil. */
  const isActive = Boolean(qod.sessionId) && qod.status !== "UNAVAILABLE";

  // Aktif oturumda kalan sure akar.
  useInterval(() => setRemaining((current) => Math.max(0, current - 1)), isActive ? 1000 : null);

  // Ana ekran olcumu: kullanici dogrulandiktan sonra baslar, kayit basladiginda
  // durur (bkz. pauseSampling) — indirecegimiz hattan calmasin.
  useEffect(() => {
    if (!isLive || !session.flowId) return undefined;

    const monitor = createBandwidthMonitor({
      masterUrl,
      onSample: (sample) => setSamples((current) => [...current, sample].slice(-BANDWIDTH.sampleWindow)),
    });
    monitorRef.current = monitor;
    monitor.start();

    return () => {
      monitor.stop();
      monitorRef.current = null;
    };
  }, [isLive, masterUrl, session.flowId]);

  const pauseSampling = useCallback(() => monitorRef.current?.stop(), []);
  const resumeSampling = useCallback(() => monitorRef.current?.start(), []);

  const enable = useCallback(async () => {
    setSkipped(false);
    setQod({ ...INITIAL, status: "REQUESTED", attempt: 1 });
    addTrace({ label: "POST /sessions", code: "…", status: "info", meta: `qosProfile=${QOD.profile} · scope=${QOD.scope}` });

    // Istek ucarken ekranda ilerleme gostergesi. Not: bu bir "polling" degil —
    // sorgulanacak bir uc yok, yalnizca beklerken sayac akiyor.
    clearInterval(pollTimer.current);
    pollTimer.current = setInterval(() => {
      setQod((current) =>
        current.status === "REQUESTED" ? { ...current, attempt: Math.min(current.attempt + 1, RULES.qodPollAttempts) } : current
      );
    }, RULES.qodPollIntervalMs);

    try {
      let created;
      try {
        created = await api.createQodSession(session.flowId, RULES.qodDurationSeconds);
      } catch (error) {
        // access_token 300 sn'de doluyor. Kullaniciyi hata ekranina dusurmek
        // yerine sessizce yeni bir yetkilendirme turu yapip tekrar deniyoruz
        // (OGW dokumani Adim 14: "suresi bittiyse Adim 3-8 tekrarlanir").
        if (!isTokenExpired(error)) throw error;
        const freshFlowId = await refreshSession();
        created = await api.createQodSession(freshFlowId, RULES.qodDurationSeconds);
      }
      clearInterval(pollTimer.current);

      // Yanit ne dondurduyse o saklanir. qosStatus genelde REQUESTED gelir;
      // AVAILABLE'a gectigini sorabilecegimiz bir uc olmadigi icin uydurmuyoruz.
      setQod({
        status: "ACTIVE",
        sessionId: created.sessionId ?? null,
        qosStatus: created.qosStatus ?? null,
        qosProfile: created.qosProfile ?? QOD.profile,
        duration: created.duration ?? null,
        attempt: 0,
        error: null,
      });
      setRemaining(created.duration ?? RULES.qodDurationSeconds);
      setQodAt(Date.now());

      // Kanit satiri: hakem bu satiri gorup +5'i verir (sartname 3.6).
      addTrace({
        label: "POST /sessions",
        code: "201",
        status: "success",
        meta: [
          `sessionId=${created.sessionId ?? "—"}`,
          `qosProfile=${created.qosProfile ?? QOD.profile}`,
          `duration=${created.duration ?? "—"}`,
          `qosStatus=${created.qosStatus ?? "—"}`,
        ].join(" · "),
      });
    } catch (error) {
      clearInterval(pollTimer.current);
      setQod({
        status: "UNAVAILABLE",
        sessionId: null,
        attempt: 0,
        error: describeQodError(error),
      });
      addTrace({ label: "POST /sessions", code: String(error.status || 409), status: "error", meta: error.code });
    }
  }, [api, addTrace, refreshSession, session.flowId]);

  /**
   * Oturumu ekranda birak.
   *
   * Not: Turkcell'in QoD spesifikasyonunda yalnizca `createSession` tanimli —
   * silme ucu yok. Bu yuzden sebekede bir sey yapamiyoruz, sadece uygulama
   * durumunu sifirliyoruz. Daha once buraya "DELETE /sessions 204" diye bir iz
   * kaydi yaziliyordu; atilmayan bir istegi kaydetmemek icin kaldirildi.
   */
  const release = useCallback(() => {
    clearInterval(pollTimer.current);
    setQod(INITIAL);
    setRemaining(RULES.qodDurationSeconds);
    setQodAt(null);
    addTrace({ label: "qod.release", code: "—", status: "info", meta: "oturum ekrandan kaldırıldı (şebekede işlem yok)" });
  }, [addTrace]);

  /** QoD'suz devam: hatayi temizler ama oturum acmaz. Puan kaybi yok,
   *  akis kilitlenmez — video adimi 240p ile devam eder. */
  const skip = useCallback(() => {
    setQod((current) => ({ ...current, status: "IDLE", error: null }));
    setSkipped(true);
  }, []);

  const value = useMemo(
    () => ({
      qod,
      remaining,
      /** Gercek olcumler — ana ekrandaki egri bunu cizer. */
      samples,
      /** Oturumun acildigi an; egride dikey cizgi. null ise QoD henuz acilmadi. */
      qodAt,
      isActive,
      skipped,
      /** Video adimina gecilebilir mi: oturum acildi, reddedildi ya da atlandi. */
      settled: isActive || qod.status === "UNAVAILABLE" || skipped,
      scoreEarned: isActive,
      enable,
      release,
      skip,
      retry: enable,
      /** Kayit sirasinda olcumu durdur — indirilecek hattan calmasin. */
      pauseSampling,
      resumeSampling,
    }),
    [qod, remaining, samples, qodAt, isActive, skipped, enable, release, skip, pauseSampling, resumeSampling]
  );

  return <QodContext.Provider value={value}>{children}</QodContext.Provider>;
}

export function useQod() {
  const context = useContext(QodContext);
  if (!context) throw new Error("useQod, QodProvider icinde kullanilmali");
  return context;
}

/** Backend'in TOKEN_EXPIRED yaniti (401) — sessiz yeniden yetkilendirme tetikler. */
function isTokenExpired(error) {
  return error?.status === 401 || error?.code === "TOKEN_EXPIRED";
}

/**
 * Hata kodunu kullanicinin anlayacagi mesaja cevirir.
 * Onceden her hata "kapasite ayrilamadi" diye gosteriliyordu; oysa suresi
 * dolmus token ile kapasite yoklugu bambaska sorunlar.
 */
function describeQodError(error) {
  const ogwCode = error?.details?.details?.code;
  const code = ogwCode || error?.code;

  const known = {
    TOKEN_EXPIRED: {
      title: "Oturum süresi doldu",
      message: "Yeniden doğrulama yapılamadı. Çıkış yapıp tekrar giriş yapın.",
    },
    NV_NOT_COMPLETED: {
      title: "Numara doğrulaması tamamlanmadı",
      message: "QoD için önce numara doğrulama adımı bitmeli.",
    },
    NOT_FOUND: {
      title: "Oturum bulunamadı",
      message: "Backend bu oturumu tanımıyor. Çıkış yapıp tekrar giriş yapın.",
    },
    UNREACHABLE: {
      title: "Backend'e ulaşılamıyor",
      message: "Telefon ile backend aynı ağda mı, backend ayakta mı kontrol edin.",
    },
    TIMEOUT: {
      title: "Backend zaman aşımı",
      message: "İstek yanıtsız kaldı. Tekrar deneyebilirsiniz.",
    },
    "QUALITY_ON_DEMAND.QOS_PROFILE_NOT_APPLICABLE": {
      title: "QoS profili kullanılamıyor",
      message: "Operatör 'teknofest2026' profilini şu an açamıyor. Akış kesilmez — puan kaybı olmadan devam edebilirsiniz.",
    },
    CONFLICT: {
      title: "Açık bir oturum var",
      message: "Bu cihaz için zaten bir QoD oturumu mevcut. Kapanmasını bekleyin ya da tekrar deneyin.",
    },
  };

  const match = known[code] ?? {
    title: "QoD oturumu açılamadı",
    message:
      error?.message ||
      "Operatör bu hücrede hızlandırma kapasitesi ayıramadı. Akış kesilmez — puan kaybı olmadan devam edebilirsiniz.",
  };

  return { code: `QOD-${error?.status || 409}`, detail: code || "UNKNOWN", ...match };
}

