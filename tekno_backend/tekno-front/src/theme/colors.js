/**
 * Tasarim dokumanindaki palet (bkz. "00 · Tasarim dili").
 * Kagit zemin, tek sari vurgu, durum renkleri yalnizca durum icin.
 */
export const colors = {
  // Yuzeyler
  paper: "#F2F0EA", // zemin
  surface: "#F7F5F0", // ikincil zemin / icerik alani
  card: "#FFFFFF", // kart
  line: "#E3DFD5", // cizgi
  lineSoft: "#EFEBE3", // ic ayirici
  borderStrong: "#D5D0C4", // ikincil buton cercevesi

  // Mürekkep
  ink: "#15181D",
  inkMuted: "#5F656E",
  inkFaint: "#7A7F87",
  inkDisabled: "#9A9EA5",
  inkGhost: "#A4A8AE",
  inkPlaceholder: "#8B8778",

  // Vurgu
  accent: "#FFC629",
  accentDeep: "#B08800",
  accentText: "#9A7100",

  // Basarili
  success: "#0E7C57",
  successBg: "#E2F3EC",

  // Uyari
  warning: "#FFC629",
  warningBg: "#FFF3D1",
  warningSurface: "#FFF9E8",
  warningBorder: "#F0DFA8",
  warningText: "#7A6320",
  warningMono: "#A08A45",

  // Hata
  danger: "#C0392B",
  dangerBg: "#FBE8E5",
  dangerSurface: "#FDF1EF",
  dangerBorder: "#E9C7C1",
  dangerTitle: "#A62F22",
  dangerText: "#8A4A40",
  dangerMono: "#B07A70",

  // Bilgi
  info: "#1F4FD8",
  infoBg: "#E6EDFD",

  // Notr / pasif
  idleBg: "#EEEBE3",
  disabledBg: "#EEEBE3",

  // Sabitler
  white: "#FFFFFF",
  overlay: "rgba(21,24,29,.28)",
  placeholderA: "#E9E5DC",
  placeholderB: "#E3DFD5",
};

/** Durum -> renk esleme; Badge, ErrorCard ve TraceItem ayni haritayi kullanir. */
export const tones = {
  neutral: { bg: colors.idleBg, fg: colors.inkFaint, border: colors.line },
  success: { bg: colors.successBg, fg: colors.success, border: colors.success },
  warning: { bg: colors.warningBg, fg: colors.accentText, border: colors.warningBorder },
  info: { bg: colors.infoBg, fg: colors.info, border: colors.info },
  danger: { bg: colors.dangerBg, fg: colors.danger, border: colors.dangerBorder },
};
