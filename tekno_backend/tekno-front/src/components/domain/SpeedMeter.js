import { useEffect, useRef } from "react";
import { Animated, Easing, StyleSheet, View } from "react-native";

import { colors, radius, spacing } from "../../theme";
import { Mono, Text } from "../primitives/Text";

/**
 * Kayit sirasindaki indirme hizi — parti parti bar grafigi.
 *
 * Her bar bir segment partisinin GERCEK hizi (o partinin baytlari / o partinin
 * suresi). Kumulatif ortalama kullanilmiyor; oyle olsa grafik duzlesir ve
 * hizdaki dalgalanma gorunmezdi.
 *
 * Renk tek tonlu ve acik gri: sari vurgu burada kullanilmiyor, cunku deger
 * karsilastirmasini yukseklik zaten tasiyor. En son olcum yalnizca bir tik koyu
 * — "su an" okunur kalsin ama grafik alacali gorunmesin.
 *
 * Henuz inmemis partiler soluk yuva olarak duruyor; grafik bastan yapisini
 * gosterir, tek olcumle bos gorunmez.
 */

const CHART_HEIGHT = 76;
/** Bar sayisi bunu asarsa en yeniler gosterilir. */
const MAX_BARS = 28;
const GROW_MS = 420;

export function SpeedMeter({ mbps, speeds = [], expectedSamples = 0, style }) {
  const series = speeds;
  const hasData = series.length > 0;

  const peak = hasData ? Math.max(...series) : 0;
  const floor = hasData ? Math.min(...series) : 0;
  const average = hasData ? series.reduce((sum, v) => sum + v, 0) / series.length : 0;
  // Olcek tepe degerin biraz ustu; en az 10 Mbps ki yavas hatta barlar tavana yapismasin.
  const scale = Math.max(peak * 1.1, 10);

  // Bekleyen yuvalar: beklenen parti sayisi kadar yer ayirip inenleri doldur.
  const slotCount = Math.min(Math.max(expectedSamples, series.length), MAX_BARS);
  const visible = series.slice(-slotCount);
  const pending = Math.max(slotCount - visible.length, 0);

  return (
    <View style={[styles.wrap, style]}>
      <View style={styles.headRow}>
        <Mono variant="label" color={colors.inkFaint}>
          İNDİRME HIZI
        </Mono>
        <View style={styles.nowRow}>
          <Mono variant="metricSm" color={colors.ink}>
            {hasData ? mbps.toFixed(1) : "—"}
          </Mono>
          <Text variant="tiny" color={colors.inkMuted}>
            Mbps
          </Text>
        </View>
      </View>

      <View style={styles.chartRow}>
        <View style={styles.scaleCol}>
          <Mono variant="caption" color={colors.inkGhost}>
            {scale.toFixed(0)}
          </Mono>
          <Mono variant="caption" color={colors.inkGhost}>
            0
          </Mono>
        </View>

        <View style={styles.chart}>
          {series.length > 1 ? (
            <View style={[styles.averageLine, { bottom: (average / scale) * CHART_HEIGHT }]} />
          ) : null}

          <View style={styles.bars}>
            {visible.map((value, index) => (
              <Bar
                key={`v-${index}`}
                height={Math.max(3, (Math.min(value, scale) / scale) * CHART_HEIGHT)}
                latest={index === visible.length - 1}
              />
            ))}
            {Array.from({ length: pending }).map((_, index) => (
              <View key={`p-${index}`} style={[styles.bar, styles.barPending]} />
            ))}
          </View>
        </View>
      </View>

      <View style={styles.axisRow}>
        <Mono variant="caption" color={colors.inkGhost}>
          {series.length}
          {expectedSamples ? ` / ${Math.min(expectedSamples, MAX_BARS)}` : ""} ölçüm
        </Mono>
        {series.length > 1 ? (
          <Mono variant="caption" color={colors.inkGhost}>
            ort {average.toFixed(1)} · min {floor.toFixed(1)} · maks {peak.toFixed(1)}
          </Mono>
        ) : null}
      </View>
    </View>
  );
}

/**
 * Tek bar. Yeni olcum geldiginde sifirdan hedef yuksekligine buyur; olcek
 * degisince (yeni tepe deger) mevcut barlar da yeni yuksekliklerine akar.
 *
 * useNativeDriver kapali: yukseklik native driver ile animasyon edilemiyor.
 * 14 kucuk view icin JS tarafi yeterli.
 */
function Bar({ height, latest }) {
  const grow = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(grow, {
      toValue: height,
      duration: GROW_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [grow, height]);

  return (
    <Animated.View
      style={[styles.bar, { height: grow, backgroundColor: latest ? colors.inkFaint : colors.inkDisabled }]}
    />
  );
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: colors.card,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.lineSoft,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  headRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  nowRow: { flexDirection: "row", alignItems: "baseline", gap: 4 },
  chartRow: { flexDirection: "row", gap: spacing.sm },
  scaleCol: { height: CHART_HEIGHT, justifyContent: "space-between", alignItems: "flex-end" },
  chart: {
    flex: 1,
    height: CHART_HEIGHT,
    borderLeftWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.lineSoft,
    paddingLeft: 4,
    justifyContent: "flex-end",
  },
  averageLine: { position: "absolute", left: 0, right: 0, height: 1, backgroundColor: colors.line },
  bars: { flexDirection: "row", alignItems: "flex-end", gap: 2, height: CHART_HEIGHT },
  bar: { flex: 1, borderTopLeftRadius: 2, borderTopRightRadius: 2, minWidth: 3 },
  barPending: { height: 3, backgroundColor: colors.lineSoft },
  axisRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
});
