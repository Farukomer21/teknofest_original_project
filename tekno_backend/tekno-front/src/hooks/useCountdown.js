import { useCallback, useEffect, useState } from "react";

import { useInterval } from "./useInterval";

/**
 * Saniye bazli geri sayim. `running` false iken sayac durur, `reset` bastan baslatir.
 * Sifira ulastiginda `onExpire` bir kez cagrilir.
 */
export function useCountdown({ seconds, running = false, onExpire }) {
  const [remaining, setRemaining] = useState(seconds);

  useEffect(() => {
    setRemaining(seconds);
  }, [seconds]);

  useInterval(
    () => {
      setRemaining((current) => {
        if (current <= 1) {
          onExpire?.();
          return 0;
        }
        return current - 1;
      });
    },
    running && remaining > 0 ? 1000 : null
  );

  const reset = useCallback(() => setRemaining(seconds), [seconds]);

  return { remaining, reset, expired: remaining === 0 };
}

/** Yukari sayan sayac (kayit suresi, gecen inference suresi). */
export function useElapsed({ running = false, limit = Infinity, onLimit }) {
  const [elapsed, setElapsed] = useState(0);

  useInterval(
    () => {
      setElapsed((current) => {
        const next = current + 1;
        if (next >= limit) {
          onLimit?.();
          return limit;
        }
        return next;
      });
    },
    running ? 1000 : null
  );

  const reset = useCallback(() => setElapsed(0), []);

  return { elapsed, reset };
}
