import { useEffect, useRef } from "react";

/**
 * Kurulum/temizlik yonetimini tek yerde toplayan interval hook'u.
 * `delay` null verilirse zamanlayici durur — durum makineleri bunu kullanir.
 */
export function useInterval(callback, delay) {
  const savedCallback = useRef(callback);

  useEffect(() => {
    savedCallback.current = callback;
  }, [callback]);

  useEffect(() => {
    if (delay === null || delay === undefined) return undefined;
    const id = setInterval(() => savedCallback.current(), delay);
    return () => clearInterval(id);
  }, [delay]);
}
