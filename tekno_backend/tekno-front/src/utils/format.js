/** mm:ss — sayac ve sure gosterimlerinin tek kaynagi. */
export function formatDuration(totalSeconds) {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const minutes = String(Math.floor(safe / 60)).padStart(2, "0");
  const seconds = String(safe % 60).padStart(2, "0");
  return `${minutes}:${seconds}`;
}

/**
 * Saat damgasi (09:42:01) — log satirlari ve backend'in bildirdigi zamanlar icin.
 * ISO string de kabul eder; deger yoksa/gecersizse "—".
 */
export function formatClock(value = new Date(), withSeconds = true) {
  const date = value instanceof Date ? value : new Date(value);
  if (!value || Number.isNaN(date.getTime())) return "—";
  const pad = (v) => String(v).padStart(2, "0");
  const base = `${pad(date.getHours())}:${pad(date.getMinutes())}`;
  return withSeconds ? `${base}:${pad(date.getSeconds())}` : base;
}

export function formatMegabytes(bytes) {
  return `${Math.round(bytes / (1024 * 1024))} MB`;
}

/** "+905390000020" -> "+90 539 000 00 20" */
export function formatPhone(e164) {
  const digits = e164.replace(/\D/g, "").slice(-10);
  if (digits.length !== 10) return e164;
  return `+90 ${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6, 8)} ${digits.slice(8, 10)}`;
}

/** Uzun id'leri kartlarda kisaltir: c7f2-19ab-4d10 -> c7f2-19ab */
export function shortId(id, parts = 2) {
  if (!id) return "—";
  return id.split("-").slice(0, parts).join("-");
}

export function formatSha(sha) {
  if (!sha || sha.length < 12) return sha || "—";
  return `${sha.slice(0, 4)}…${sha.slice(-4)}`;
}

