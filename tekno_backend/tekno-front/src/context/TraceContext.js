import { createContext, useCallback, useContext, useMemo, useState } from "react";

import { formatClock } from "../utils/format";

/**
 * Tum akisin tek listesi (tasarim: 06.0 Trace).
 * Her servis cagrisi buraya bir satir yazar; hatalar da dahil.
 */
const TraceContext = createContext(null);

export function TraceProvider({ children }) {
  const [entries, setEntries] = useState([]);

  const addTrace = useCallback((entry) => {
    setEntries((current) => [
      ...current,
      {
        id: `${Date.now()}-${current.length}`,
        at: formatClock(),
        status: "info",
        ...entry,
      },
    ]);
  }, []);

  const clearTrace = useCallback(() => setEntries([]), []);

  /** Dışa aktarım / Lifebox paylaşımı icin duz metin. */
  const asText = useCallback(
    () =>
      entries
        .map((entry) => `${entry.at} ${entry.label} ${entry.code ?? ""} ${entry.meta ?? ""}`.trim())
        .join("\n"),
    [entries]
  );

  const value = useMemo(() => ({ entries, addTrace, clearTrace, asText }), [entries, addTrace, clearTrace, asText]);

  return <TraceContext.Provider value={value}>{children}</TraceContext.Provider>;
}

export function useTrace() {
  const context = useContext(TraceContext);
  if (!context) throw new Error("useTrace, TraceProvider icinde kullanilmali");
  return context;
}
