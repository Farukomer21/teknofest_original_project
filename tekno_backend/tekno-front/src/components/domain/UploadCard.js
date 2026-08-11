import { StyleSheet, View } from "react-native";

import { colors, radius, spacing } from "../../theme";
import { BarChart } from "../data/BarChart";
import { ProgressBar } from "../feedback/ProgressBar";
import { StepItem } from "../feedback/StepItem";
import { Button } from "../primitives/Button";
import { Card, CardHeader } from "../primitives/Card";
import { Mono, Text } from "../primitives/Text";

/** Yukleme ilerlemesi (tasarim: 04.0). */
export function UploadCard({ capture, progress, onCancel }) {
  const uploadedMb = Math.round(capture.sizeMb * progress);
  const remainingSeconds = Math.max(1, Math.round((1 - progress) * 60));

  return (
    <Card>
      <CardHeader label="BACKEND'E YÜKLEME" badge="YÜKLENİYOR" badgeTone="info" />

      <View style={styles.fileRow}>
        <View style={styles.fileIcon}>
          <Mono variant="badge" color={colors.inkFaint}>
            MP4
          </Mono>
        </View>
        <View style={styles.fileMeta}>
          <Text variant="bodySm">{capture.fileName}</Text>
          <Mono variant="caption">
            {capture.rendition} · {capture.durationLabel} · {capture.sizeMb} MB
          </Mono>
        </View>
      </View>

      <ProgressBar value={progress} color={colors.info} />

      <View style={styles.progressMeta}>
        <Mono variant="caption">
          {uploadedMb} / {capture.sizeMb} MB
        </Mono>
        <Mono variant="caption">~{remainingSeconds} sn kaldı</Mono>
      </View>

      <Button title="İptal et" variant="quiet" size="sm" onPress={onCancel} />
    </Card>
  );
}

/** Dort adimli yukleme hatti — nerede takildigi aninda gorunur (tasarim: 04.0 "HAT"). */
export function UploadPipelineCard({ stages, activeIndex }) {
  return (
    <Card padding={spacing.lg}>
      <Mono variant="label">HAT</Mono>
      {stages.map((stage, index) => (
        <StepItem
          key={stage.key}
          label={stage.label}
          size={18}
          state={index < activeIndex ? "done" : index === activeIndex ? "active" : "pending"}
        />
      ))}
    </Card>
  );
}

/** Backend saglik grafigi: sorun agda mi sunucuda mi ayirir (tasarim: 04.1). */
export function BackendHealthCard({ samples, reachable }) {
  const failed = samples.filter((sample) => sample.ok === false).length;

  return (
    <Card padding={spacing.lg}>
      <View style={styles.healthHead}>
        <Text variant="bodySm">Backend health</Text>
        <Mono variant="caption" color={reachable ? colors.success : colors.danger}>
          {reachable ? "HEALTHY" : "UNREACHABLE"}
        </Mono>
      </View>
      <BarChart
        height={22}
        bars={samples.map((sample) => ({
          value: sample.value,
          color: sample.ok === true ? colors.success : sample.ok === "warn" ? colors.accent : colors.danger,
        }))}
      />
      <Mono variant="caption">
        son {samples.length} sağlık kontrolü · {failed} başarısız
      </Mono>
    </Card>
  );
}

const styles = StyleSheet.create({
  fileRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  fileIcon: {
    width: 42,
    height: 42,
    borderRadius: radius.tile,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: "center",
    justifyContent: "center",
  },
  fileMeta: { flex: 1, gap: 2 },
  progressMeta: { flexDirection: "row", justifyContent: "space-between" },
  healthHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
});
