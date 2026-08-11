import { StyleSheet, View } from "react-native";

import { colors, spacing } from "../../theme";
import { ProgressBar } from "../feedback/ProgressBar";
import { Dot } from "../primitives/Badge";
import { Button } from "../primitives/Button";
import { Card } from "../primitives/Card";
import { Mono, Text } from "../primitives/Text";
import { RULES } from "../../utils/constants";
import { formatDuration } from "../../utils/format";

/**
 * Kayit karti (tasarim: 03.0). Sayac 5 dakikalik siniri geri sayar,
 * sure kritik oldugu icin sabit konumda ve mono ile gosterilir.
 */
export function RecordingCard({ elapsed, segment, sizeMb, onStop }) {
  const progress = elapsed / RULES.recordingLimitSeconds;

  return (
    <Card tone="dangerStrong" padding={spacing.lg}>
      <View style={styles.head}>
        <View style={styles.title}>
          <Dot color={colors.danger} size={9} />
          <Text variant="strong">Kaydediliyor</Text>
        </View>
        <Mono variant="data" color={colors.danger} style={styles.timer}>
          {formatDuration(elapsed)}
        </Mono>
      </View>

      <ProgressBar value={progress} color={colors.danger} />

      <View style={styles.meta}>
        <Mono variant="caption">
          segment {segment.current}/{segment.total}
        </Mono>
        <Mono variant="caption">{sizeMb} MB · mp4</Mono>
      </View>

      <Button title="Kaydı durdur ve dışa aktar" variant="secondary" size="sm" onPress={onStop} />
    </Card>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  title: { flexDirection: "row", alignItems: "center", gap: spacing.sm + 1 },
  timer: { fontSize: 14 },
  meta: { flexDirection: "row", justifyContent: "space-between" },
});
