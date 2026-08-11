import * as WebBrowser from "expo-web-browser";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";

import { useApi, useScenario } from "./ScenarioContext";
import { useTrace } from "./TraceContext";
import { isValidNational, toE164 } from "../components/forms/PhoneField";
import { ApiError } from "../services/httpClient";
import { readTransport, TRANSPORT } from "../services/networkService";
import { RULES } from "../utils/constants";
import { formatClock, formatPhone } from "../utils/format";

/**
 * Numara dogrulama akisi (tasarim: 01.x).
 * status: idle | verifying | verified | failed
 * Oturum suresi dolunca `sessionExpired` true olur; ekranlar sokulmez,
 * uzerine "Oturum sona erdi" diyalogu gelir (tasarim: 06.1).
 */
const AuthContext = createContext(null);

const INITIAL = {
  status: "verified",
  flowId: "mock-flow-id",
  correlationId: "mock-correlation-id",
  error: null,
};

export function AuthProvider({ children }) {
  const api = useApi();
  const { scenario } = useScenario();
  const { addTrace } = useTrace();

  // Bos baslar: dogrulama artik gercek Open Gateway'e gidiyor, numara SIM
  // kartindaki numarayla ayni olmali. Onceden mock'un test numarasi doluydu.
  const [phone, setPhone] = useState("");
  const [session, setSession] = useState(INITIAL);
  const [transport, setTransport] = useState(null);
  const [bootChecked, setBootChecked] = useState(false);
  const [wifiBlockVisible, setWifiBlockVisible] = useState(false);
  const [sessionExpired, setSessionExpired] = useState(false);
  const [logs, setLogs] = useState([]);
  const [logsExpanded, setLogsExpanded] = useState(false);

  const expiryTimer = useRef(null);

  const appendLog = useCallback((text, color) => {
    setLogs((current) => [...current, { text: `${formatClock()} ${text}`, color }]);
  }, []);

  /**
   * Acilis kontrolu (tasarim: 01.0). Wi-Fi aciksa dogrulama hic denenmez.
   * Sahne kontrolundeki "Tasiyici yolu" secimi cihazin gercek agini ezer —
   * masaustu/simulator testinde Wi-Fi engeline takilmadan calisilabilsin diye.
   */
  const checkTransport = useCallback(async () => {
    const override = scenario.network;
    const detected =
      override === "auto"
        ? await readTransport()
        : override === "wifi"
          ? TRANSPORT.WIFI
          : TRANSPORT.CELLULAR;
    setTransport(detected);
    setBootChecked(true);
    return detected;
  }, [scenario.network]);

  const startExpiryCountdown = useCallback(() => {
    clearTimeout(expiryTimer.current);
    expiryTimer.current = setTimeout(() => setSessionExpired(true), RULES.sessionTtlSeconds * 1000);
  }, []);

  const signIn = useCallback(async () => {
    if (!isValidNational(phone)) {
      setSession({ ...INITIAL, status: "failed", error: NV_INVALID_INPUT });
      setLogsExpanded(true);
      return;
    }

    const detected = await checkTransport();
    if (detected === TRANSPORT.WIFI) {
      appendLog("net.type=WIFI — doğrulama denenmedi", undefined);
      setWifiBlockVisible(true);
      return;
    }

    setSession({ ...INITIAL, status: "verifying" });
    setLogs([]);
    appendLog("net.type=CELLULAR");
    appendLog("auth.start scope=number-verification");

    try {
      const start = await api.startVerification(toE164(phone));
      setSession((current) => ({ ...current, flowId: start.flowId, correlationId: start.correlationId }));
      appendLog("redirect 302 → operator-idp");

      // Live modda operator onay sayfasi tarayicida acilir (OIDC 3-legged).
      if (start.authorizeUrl) {
        await WebBrowser.openAuthSessionAsync(start.authorizeUrl);
      }

      const result = await api.getVerificationStatus(start.flowId);
      appendLog(`POST /verify 200 verified=${result.devicePhoneNumberVerified}`);

      if (result.devicePhoneNumberVerified) {
        setSession({
          status: "verified",
          flowId: start.flowId,
          correlationId: start.correlationId,
          error: null,
        });
        setLogsExpanded(false);
        startExpiryCountdown();
        addTrace({ label: "POST /verify", code: "200", status: "success", meta: "verified=true" });
        return;
      }

      appendLog("flow=FAILED reason=MSISDN_MISMATCH", "#C0392B");
      setSession({ status: "failed", flowId: start.flowId, correlationId: start.correlationId, error: NV_MISMATCH });
      setLogsExpanded(true);
      addTrace({ label: "POST /verify", code: "200", status: "error", meta: "verified=false" });
    } catch (error) {
      appendLog(`error ${error.code}`, "#C0392B");
      setSession({
        ...INITIAL,
        status: "failed",
        error: { code: `NV-${error.status || 500}`, detail: error.code, message: error.message },
      });
      setLogsExpanded(true);
      addTrace({ label: "POST /verify", code: String(error.status || 500), status: "error", meta: error.code });
    }
  }, [api, addTrace, appendLog, checkTransport, phone, startExpiryCountdown]);

  const dismissWifiBlock = useCallback(async () => {
    setWifiBlockVisible(false);
    await checkTransport();
  }, [checkTransport]);

  const signOut = useCallback(() => {
    clearTimeout(expiryTimer.current);
    setSession(INITIAL);
    setSessionExpired(false);
    setLogs([]);
    setLogsExpanded(false);
  }, []);

  /** Token suresi dolduktan sonra yeniden dogrulama — veriler silinmez. */
  const reverify = useCallback(() => {
    clearTimeout(expiryTimer.current);
    setSessionExpired(false);
    setSession((current) => ({ ...current, status: "idle" }));
    addTrace({ label: "AUTH-401", code: "401", status: "error", meta: "token expired · yeniden doğrulama" });
  }, [addTrace]);

  /**
   * Yeniden yetkilendirme (OGW Adim 3-8).
   *
   * access_token 300 saniyede doluyor (`expires_in=300`) ve refresh_token yok —
   * doküman Adim 14 bu durumda "Adim 3'ten Adim 8'e kadarki kismin tekrarlanmasini"
   * soyluyor. Yani yeni bir /authorize turu gerekiyor.
   *
   * DIKKAT — bu SESSIZ DEGIL: `openAuthSessionAsync` telefonda bir tarayici
   * sayfasi aciyor. Hucresel agda kimlik dogrulama kullanicidan bir sey istemez
   * (SMS/OTP yok, sebeke dogrular), ama sayfa acilir ve `returnUrl` verilmedigi
   * icin KENDILIGINDEN KAPANMAZ — kullanici kapatana kadar bu promise beklemede
   * kalir. Ilk giristeki `signIn` de ayni sekilde calisiyor.
   *
   * @returns {Promise<string>} yeni flowId
   */
  const refreshSession = useCallback(async () => {
    appendLog("auth.refresh — access_token süresi doldu");
    addTrace({ label: "auth.refresh", code: "401", status: "info", meta: "yeni yetkilendirme turu" });

    const start = await api.startVerification(toE164(phone));
    if (start.authorizeUrl) {
      await WebBrowser.openAuthSessionAsync(start.authorizeUrl);
    }

    const result = await api.getVerificationStatus(start.flowId);
    if (!result.devicePhoneNumberVerified) {
      throw new ApiError("Yeniden doğrulama başarısız.", { code: "REAUTH_FAILED", status: 403 });
    }

    setSession({
      status: "verified",
      flowId: start.flowId,
      correlationId: start.correlationId,
      error: null,
    });
    startExpiryCountdown();
    addTrace({ label: "auth.refresh", code: "200", status: "success", meta: "yeni access_token" });
    return start.flowId;
  }, [api, addTrace, appendLog, phone, startExpiryCountdown]);

  /** Sahne kontrol panelinden 06.1 ekranini tetiklemek icin. */
  const expireSessionNow = useCallback(() => setSessionExpired(true), []);

  useEffect(() => () => clearTimeout(expiryTimer.current), []);

  const value = useMemo(
    () => ({
      phone,
      setPhone,
      phoneE164: toE164(phone),
      phoneDisplay: formatPhone(toE164(phone)),
      session,
      transport,
      bootChecked,
      logs,
      logsExpanded,
      wifiBlockVisible,
      sessionExpired,
      isVerified: session.status === "verified",
      toggleLogs: () => setLogsExpanded((current) => !current),
      checkTransport,
      signIn,
      dismissWifiBlock,
      hideWifiBlock: () => setWifiBlockVisible(false),
      signOut,
      reverify,
      refreshSession,
      expireSessionNow,
    }),
    [
      phone,
      session,
      transport,
      bootChecked,
      logs,
      logsExpanded,
      wifiBlockVisible,
      sessionExpired,
      checkTransport,
      signIn,
      dismissWifiBlock,
      signOut,
      reverify,
      refreshSession,
      expireSessionNow,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth, AuthProvider icinde kullanilmali");
  return context;
}

const NV_MISMATCH = {
  code: "NV-403",
  detail: "devicePhoneNumberVerified: false",
  title: "Giriş yapılamadı",
  message: "Numara operatör tarafından doğrulanamadı. SIM kartındaki numara ile girdiğiniz numara aynı değil.",
};

const NV_INVALID_INPUT = {
  code: "NV-400",
  detail: "msisdn biçimi geçersiz",
  title: "Numara geçersiz",
  message: "Numara 10 haneli olmalı ve 5 ile başlamalıdır. Örnek: 539 000 00 20.",
};
