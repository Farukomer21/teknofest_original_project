import { StyleSheet, View } from "react-native";

import { colors, spacing } from "../../theme";
import { BarChart } from "../data/BarChart";
import { Card, CardHeader } from "../primitives/Card";
import { Mono, Text } from "../primitives/Text";
import { BANDWIDTH } from "../../utils/constants";

/**
 * Olculen bant genisligi — QoD oncesi ve sonrasi.
 *
 * Sartname 4.2 "anlik bant genisligine en uygun videoyu stream etmesi" diyor;
 * bu kart o "anlik bant genisligi"nin ne oldugunu gorunur kilar. QoD oturumunun
 * sebekede karsiligi olup olmadigini gosterebilecek TEK sey de bu egri: Turkcell'in
 * QoD API'sinde oturum durumunu sorgulayacak bir uc yok.
 *
 * Butun degerler gercek olcumdur. Ornek yoksa bos gorunur — uydurma cubuk yok.
 */
export function BandwidthCard({ samples, qodAt }) {
  const latest = samples.length ? samples[samples.length - 1].mbps : null;
  const threshold = BANDWIDTH.displayHighThresholdMbps;

  // Cubuk yuksekligi penceredeki en buyuk ornege gore olceklenir; boylece
  // hat yavas da olsa hizli da olsa egrinin sekli okunur kalir.
  const peak = samples.reduce((max, s) => Math.max(max, s.mbps), 0) || 1;

  // QoD'den sonraki ilk ornek — dikey cizgi oraya konur.
  const markerIndex = qodAt ? samples.findIndex((s) => s.at >= qodAt) : -1;

  const before = qodAt ? samples.filter((s) => s.at < qodAt) : [];
  const after = qodAt ? samples.filter((s) => s.at >= qodAt) : [];

  return (
    <Card>
      <CardHeader
        label="BANT GENİŞLİĞİ"
        badge={latest === null ? "ÖLÇÜLÜYOR" : `${latest.toFixed(1)} Mbps`}
        badgeTone={latest === null ? "neutral" : latest >= threshold ? "success" : "warning"}
      />

      {samples.length ? (
        <>
          <BarChart
            bars={samples.map((sample) => ({
              value: sample.mbps / peak,
              // Renk gercek degerden gelir: esigi gecen ornek yesil.
              color: sample.mbps >= threshold ? colors.success : colors.line,
            }))}
            markerIndex={markerIndex >= 0 ? markerIndex : null}
          />

          {qodAt && before.length && after.length ? (
            <View style={styles.compare}>
              <Compare label="QoD öncesi" value={average(before)} />
              <Text variant="bodySm" color={colors.inkMuted}>
                →
              </Text>
              <Compare label="QoD sonrası" value={average(after)} tone={colors.success} />
            </View>
          ) : null}

          <Text variant="bodySm" color={colors.inkMuted}>
            {latest >= threshold
              ? `${threshold} Mbps eşiğinin üstünde — 1080p rendition indirilebilir.`
              : `${threshold} Mbps eşiğinin altında — 240p rendition daha güvenli.`}
          </Text>
        </>
      ) : (
        <Text variant="bodySm" color={colors.inkMuted}>
          Yayın sunucusundan örnek alınıyor…
        </Text>
      )}

      <Mono variant="caption" color={colors.inkGhost}>
        {qodAt ? "dikey çizgi = QoD oturumunun açıldığı an" : "QoD açıldığında bu eğride işaretlenecek"}
      </Mono>
    </Card>
  );
}

function Compare({ label, value, tone }) {
  return (
    <View style={styles.compareItem}>
      <Text variant="tiny">{label}</Text>
      <Mono variant="metricSm" color={tone}>
        {value.toFixed(1)} Mbps
      </Mono>
    </View>
  );
}

const average = (list) => list.reduce((sum, s) => sum + s.mbps, 0) / list.length;

const styles = StyleSheet.create({
  compare: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  compareItem: { gap: 3 },
});
