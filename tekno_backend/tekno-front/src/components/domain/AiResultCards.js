import { Pressable, StyleSheet, View } from "react-native";

import { colors, radius, spacing } from "../../theme";
import { StripeSurface } from "../data/StripeSurface";
import { ProgressBar } from "../feedback/ProgressBar";
import { Card, CardHeader } from "../primitives/Card";
import { Divider } from "../primitives/Divider";
import { Mono, Text } from "../primitives/Text";

/** Insan okunur ozet: arac tipi, plaka, guven skoru (tasarim: 05.1). */
export function VehicleCard({ vehicle }) {
  return (
    <Card>
      <Mono variant="label">ARAÇ</Mono>
      <View style={styles.vehicleRow}>
        <StripeSurface style={styles.crop}>
          <Mono variant="badge" color={colors.inkPlaceholder}>
            crop
          </Mono>
        </StripeSurface>
        <View style={styles.vehicleMeta}>
          <Text variant="cardTitle">
            {vehicle.typeLabel} · {vehicle.colorLabel}
          </Text>
          <Mono variant="phone">{vehicle.plate}</Mono>
        </View>
      </View>
      <View style={styles.confidenceRow}>
        <ProgressBar value={vehicle.conf} color={colors.success} height={6} style={styles.confidenceBar} />
        <Mono variant="data" color={colors.success}>
          {vehicle.conf.toFixed(2)}
        </Mono>
      </View>
    </Card>
  );
}

/** Zaman damgali tespit listesi (tasarim: 05.1). */
export function DetectionsCard({ detections, total }) {
  return (
    <Card>
      <CardHeader label="TESPİTLER" right={<Mono variant="caption">{total} olay</Mono>} />
      <View style={styles.list}>
        {/* Ayni saniyede birden fazla tespit olabilir; anahtar sirayi da icermeli. */}
        {detections.map((detection, index) => (
          <View key={`${detection.at}-${detection.label}-${index}`}>
            {index > 0 ? <Divider style={styles.rowDivider} /> : null}
            <View style={styles.detectionRow}>
              <Mono variant="caption" style={styles.detectionTime}>
                {detection.at}
              </Mono>
              <Text variant="bodySm" style={styles.detectionLabel}>
                {detection.label}
              </Text>
              <Mono variant="caption" color={detection.conf >= 0.8 ? colors.success : colors.accentText}>
                {detection.conf.toFixed(2)}
              </Mono>
            </View>
          </View>
        ))}
      </View>
    </Card>
  );
}

/** En altta ham results.json — hakem hangi katmani isterse orada (tasarim: 05.1). */
export function RawJsonCard({ json, onCopy }) {
  return (
    <Card padding={spacing.lg}>
      <View style={styles.jsonHead}>
        <Mono variant="label">HAM JSON</Mono>
        <Pressable onPress={onCopy} accessibilityRole="button" hitSlop={8}>
          <Mono variant="caption" color={colors.info}>
            kopyala
          </Mono>
        </Pressable>
      </View>
      <View style={styles.jsonBody}>
        <Mono variant="log" color={colors.inkMuted}>
          {json}
        </Mono>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  vehicleRow: { flexDirection: "row", alignItems: "center", gap: spacing.md + 2 },
  crop: { width: 54, height: 54, borderRadius: radius.buttonLg },
  vehicleMeta: { flex: 1, gap: 3 },
  confidenceRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  confidenceBar: { flex: 1 },
  list: { gap: spacing.sm + 1 },
  rowDivider: { marginBottom: spacing.sm + 1 },
  detectionRow: { flexDirection: "row", alignItems: "center", gap: spacing.md - 1 },
  detectionTime: { width: 44 },
  detectionLabel: { flex: 1 },
  jsonHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  jsonBody: { backgroundColor: colors.surface, borderRadius: radius.tile, padding: spacing.md },
});
