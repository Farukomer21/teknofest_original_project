import { useEffect, useState } from "react";

import { useApi } from "../context/ScenarioContext";

/**
 * AI imajinin SHA256 parmak izi (sartname 1.1 / 1.5).
 *
 * Backend `docker inspect` ile okuyup onbellege aliyor; burada bir kez cekilip
 * ekranda gosteriliyor. Imaj degisirse backend yeniden baslatildiginda taze
 * deger gelir.
 *
 * @returns {{image:string, sha256:string|null, error:string|null}|null}
 */
export function useAiImage() {
  const api = useApi();
  const [info, setInfo] = useState(null);

  useEffect(() => {
    let cancelled = false;
    api
      .getImageInfo()
      .then((res) => {
        if (!cancelled) setInfo(res);
      })
      .catch((error) => {
        if (!cancelled) setInfo({ image: null, sha256: null, error: error.message });
      });
    return () => {
      cancelled = true;
    };
  }, [api]);

  return info;
}
