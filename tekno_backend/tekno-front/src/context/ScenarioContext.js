import { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";

import { createApi } from "../services/api";

/**
 * Sahne kontrolu: jurili demoda hangi sonucun uretilecegini belirler.
 * "live" modda backend ne donerse o gecerlidir; asagidaki secimler yalnizca
 * "demo" modunda taklit katmani yonlendirir.
 */
const DEFAULT_SCENARIO = {
  // Gelistirme/canli demo varsayilani "live": istekler gercek backend'e gider.
  // "demo" yalnizca sahne provasi ve backend'siz ekran gezintisi icindir.
  apiMode: "live", // demo | live
  network: "cellular", // cellular | wifi | auto (auto = cihazin gercek tasiyicisi)
  numberVerification: "success", // success | fail
  qod: "available", // available | unavailable
  stream: "stable", // stable | degraded | drop
  upload: "success", // success | fail
  ai: "done", // done | fail
};

export const SCENARIO_OPTIONS = [
  {
    key: "apiMode",
    title: "API kaynağı",
    hint: "live seçilirse istekler gerçek backend'e gider.",
    options: [
      { value: "demo", label: "Demo" },
      { value: "live", label: "Live" },
    ],
  },
  {
    key: "network",
    title: "Taşıyıcı yolu",
    hint: "wifi seçilirse 01.4 engeli çıkar; auto cihazın gerçek ağını okur.",
    options: [
      { value: "cellular", label: "Hücresel" },
      { value: "wifi", label: "Wi-Fi" },
      { value: "auto", label: "Otomatik" },
    ],
  },
  {
    key: "numberVerification",
    title: "Numara doğrulama",
    hint: "01.1 → 01.3 arası ekranları belirler.",
    options: [
      { value: "success", label: "Doğrulandı" },
      { value: "fail", label: "NV-403" },
    ],
  },
  {
    key: "qod",
    title: "Quality on Demand",
    hint: "02.1 AVAILABLE / 02.2 UNAVAILABLE.",
    options: [
      { value: "available", label: "AVAILABLE" },
      { value: "unavailable", label: "QOD-409" },
    ],
  },
  {
    key: "stream",
    title: "Yayın",
    hint: "03.0 / 03.1 / 03.2 ekranları.",
    options: [
      { value: "stable", label: "1080p" },
      { value: "degraded", label: "240p" },
      { value: "drop", label: "HLS-504" },
    ],
  },
  {
    key: "upload",
    title: "Yükleme",
    hint: "04.0 / 04.1 ekranları.",
    options: [
      { value: "success", label: "Tamam" },
      { value: "fail", label: "UP-408" },
    ],
  },
  {
    key: "ai",
    title: "AI sonucu",
    hint: "05.1 DONE / 05.2 FAILED.",
    options: [
      { value: "done", label: "DONE" },
      { value: "fail", label: "AI-500" },
    ],
  },
];

const ScenarioContext = createContext(null);

export function ScenarioProvider({ children }) {
  const [scenario, setScenario] = useState(DEFAULT_SCENARIO);

  // API katmani her istekte guncel senaryoyu okumali; render'a bagli kalmasin diye ref.
  const scenarioRef = useRef(scenario);
  scenarioRef.current = scenario;

  const api = useMemo(
    () =>
      createApi({
        getMode: () => scenarioRef.current.apiMode,
        getScenario: () => scenarioRef.current,
      }),
    []
  );

  const update = useCallback(
    (key, value) => {
      setScenario((current) => ({ ...current, [key]: value }));
      // Her secim, taklit hatalarini yeniden kurar: ayni hata ekrani tekrar gosterilebilir.
      api.resetDemoFailures();
    },
    [api]
  );

  const reset = useCallback(() => {
    setScenario(DEFAULT_SCENARIO);
    api.resetDemoFailures();
  }, [api]);

  const value = useMemo(() => ({ scenario, update, reset, api }), [scenario, update, reset, api]);

  return <ScenarioContext.Provider value={value}>{children}</ScenarioContext.Provider>;
}

export function useScenario() {
  const context = useContext(ScenarioContext);
  if (!context) throw new Error("useScenario, ScenarioProvider icinde kullanilmali");
  return context;
}

/** Servis cagrilari icin kisayol. */
export function useApi() {
  return useScenario().api;
}
