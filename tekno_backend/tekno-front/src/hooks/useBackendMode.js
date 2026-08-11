import { useEffect, useState } from "react";

import { useApi } from "../context/ScenarioContext";

/**
 * Backend hangi Open Gateway'e bagli: "mock" mu "live" mi.
 *
 * GET /health yanitindaki `mode` alanindan okunur (backend `NV_MOCK` bayragina
 * gore doldurur). Ust barda etiket olarak gosteriliyor — sahnede yanlis modda
 * demo yapmak en kotu senaryo oldugu icin bu bilgi her ekranda gorunur olmali.
 *
 * @returns {"mock"|"live"|null} null = henuz ogrenilmedi ya da erisilemedi
 */
export function useBackendMode() {
  const api = useApi();
  const [mode, setMode] = useState(null);

  useEffect(() => {
    let cancelled = false;

    api
      .health()
      .then((res) => {
        if (!cancelled) setMode(res?.mode ?? null);
      })
      .catch(() => {
        // Backend'e ulasilamadi: etiket gostermiyoruz. "live" varsaymak
        // yaniltici olurdu.
        if (!cancelled) setMode(null);
      });

    return () => {
      cancelled = true;
    };
  }, [api]);

  return mode;
}
