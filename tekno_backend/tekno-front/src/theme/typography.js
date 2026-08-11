import { colors } from "./colors";

/** expo-google-fonts anahtarlari; App.js icinde yuklenir. */
export const fonts = {
  regular: "SpaceGrotesk_400Regular",
  medium: "SpaceGrotesk_500Medium",
  semibold: "SpaceGrotesk_600SemiBold",
  bold: "SpaceGrotesk_700Bold",
  mono: "IBMPlexMono_400Regular",
  monoMedium: "IBMPlexMono_500Medium",
  monoSemibold: "IBMPlexMono_600SemiBold",
};

/** Space Grotesk varyantlari — arayuz metni. */
export const textVariants = {
  display: { fontFamily: fonts.semibold, fontSize: 28, lineHeight: 32, letterSpacing: -0.56, color: colors.ink },
  title: { fontFamily: fonts.semibold, fontSize: 22, lineHeight: 28, color: colors.ink },
  section: { fontFamily: fonts.semibold, fontSize: 20, lineHeight: 26, color: colors.ink },
  cardTitle: { fontFamily: fonts.semibold, fontSize: 19, lineHeight: 25, color: colors.ink },
  heading: { fontFamily: fonts.semibold, fontSize: 17, lineHeight: 23, color: colors.ink },
  subtitle: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 22, color: colors.ink },
  strong: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 21, color: colors.ink },
  body: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 23, color: colors.ink },
  bodySm: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 21, color: colors.ink },
  caption: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 20, color: colors.inkFaint },
  tiny: { fontFamily: fonts.regular, fontSize: 11, lineHeight: 16, color: colors.inkFaint },
};

/** IBM Plex Mono varyantlari — id, kod, olcum. */
export const monoVariants = {
  label: {
    fontFamily: fonts.mono,
    fontSize: 11,
    lineHeight: 15,
    letterSpacing: 1.32, // .12em
    color: colors.inkFaint,
    textTransform: "uppercase",
  },
  caption: { fontFamily: fonts.mono, fontSize: 11, lineHeight: 16, color: colors.inkFaint },
  log: { fontFamily: fonts.mono, fontSize: 11, lineHeight: 20, color: colors.inkFaint },
  value: { fontFamily: fonts.mono, fontSize: 12, lineHeight: 17, color: colors.ink },
  data: { fontFamily: fonts.mono, fontSize: 13, lineHeight: 18, color: colors.ink },
  badge: { fontFamily: fonts.mono, fontSize: 10, lineHeight: 13, color: colors.ink },
  phone: { fontFamily: fonts.monoMedium, fontSize: 17, lineHeight: 22, letterSpacing: 0.68, color: colors.ink },
  metric: { fontFamily: fonts.monoSemibold, fontSize: 30, lineHeight: 34, letterSpacing: -0.6, color: colors.ink },
  metricSm: { fontFamily: fonts.mono, fontSize: 17, lineHeight: 22, color: colors.ink },
};
