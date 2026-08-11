import * as Clipboard from "expo-clipboard";
import { StyleSheet, View } from "react-native";

import {
  Badge,
  Button,
  Card,
  DetectionsCard,
  ErrorCard,
  IconAction,
  ImageFingerprintCard,
  KeyValueRow,
  RawJsonCard,
  Screen,
  Spinner,
  TabHeader,
  Text,
  VehicleCard,
} from "../../components";
import { usePipeline } from "../../context/PipelineContext";
import { useAiImage } from "../../hooks/useAiImage";
import { useStream } from "../../context/StreamContext";
import { colors, spacing } from "../../theme";
import { RULES } from "../../utils/constants";
import { formatClock, formatDuration } from "../../utils/format";

/**
 * 05.0 · PROCESSING / 05.1 · DONE / 05.2 · FAILED
 * Once insan okunur ozet, sonra tespit listesi, en altta ham JSON.
 */
export function AiResultScreen({ navigation }) {
  const { ai, upload, refreshResults, retryInference } = usePipeline();
  const { capture } = useStream();
  const imageInfo = useAiImage();

  const header = (
    <TabHeader
      title="AI Sonucu"
      badge={<StatusBadge status={ai.status} />}
      action={<IconAction glyph="↻" accessibilityLabel="Yenile" onPress={refreshResults} />}
    />
  );

  if (ai.status === "IDLE") {
    return (
      <Screen header={header}>
        <Card padding={spacing.xl} style={styles.emptyCard}>
          <Text variant="cardTitle">Henüz bir çalıştırma yok</Text>
          <Text variant="bodySm" color={colors.inkMuted}>
            Önce yayını kaydedip backend'e yükleyin. Sonuç bu ekranda otomatik görünür.
          </Text>
          <Button title="Ana ekrana dön" size="md" onPress={() => navigation.navigate("Tabs", { screen: "Home" })} />
        </Card>

        {/* Calistirma olmasa da parmak izi gosterilir: hakem her an sorabilir. */}
        <ImageFingerprintCard info={imageInfo} />
      </Screen>
    );
  }

  if (ai.status === "PROCESSING") {
    return (
      <Screen header={header}>
        <View style={styles.processing}>
          <Spinner size={64} thickness={3} color={colors.info} track={colors.line} />
          <View style={styles.processingCopy}>
            <Badge label="PROCESSING" tone="info" />
            <Text variant="cardTitle" align="center">
              AI videoyu işliyor
            </Text>
            <Text variant="bodySm" color={colors.inkMuted} align="center">
              Inference başladı. Sonuç hazır olduğunda bu ekran kendiliğinden güncellenir.
            </Text>
          </View>
        </View>

        <Card padding={spacing.lg}>
          <KeyValueRow label="Kaynak" value={`video.mp4 · ${capture.rendition}`} />
          <KeyValueRow
            label="Geçen süre"
            value={`${formatDuration(ai.elapsed)} / ${formatDuration(RULES.inferenceLimitSeconds)}`}
          />
        </Card>

        {/* Hakem inference oncesi bu parmak izini ibraz edilenle karsilastirir. */}
        <ImageFingerprintCard info={imageInfo} compact />
      </Screen>
    );
  }

  if (ai.status === "FAILED") {
    return (
      <Screen header={header}>
        <ErrorCard title={ai.error.title} message={ai.error.message} code={`${ai.error.code} · ${ai.error.detail}`}>
          <Button title="Inference'ı yeniden başlat" size="md" onPress={retryInference} />
          <Button
            title="Konteyner loglarını gör"
            variant="secondary"
            size="md"
            onPress={() => navigation.navigate("ContainerLogs")}
          />
        </ErrorCard>

        <Card padding={spacing.lg}>
          <Text variant="bodySm" color={colors.inkFaint} style={styles.sectionLabel}>
            SON DENEME
          </Text>
          <KeyValueRow label="Başlangıç" value={formatClock(ai.startedAt)} />
          <KeyValueRow label="Süre" value={formatDuration(ai.elapsed)} />
          <KeyValueRow label="Deneme" value={String(ai.attempt)} />
        </Card>
      </Screen>
    );
  }

  const result = ai.result;
  // Ham JSON karti: live modda AI'in urettigi results.json aynen gosterilir.
  const json = JSON.stringify(
    result.raw ?? { status: "DONE", vehicle: result.vehicle, detections: result.detectionCount },
    null,
    2
  );

  return (
    <Screen header={header}>
      <VehicleCard vehicle={result.vehicle} />
      <DetectionsCard detections={result.detections} total={result.detectionCount} />
      <RawJsonCard json={json} onCopy={() => Clipboard.setStringAsync(json)} />
      <ImageFingerprintCard info={imageInfo} results={ai.fingerprint} />
      <KeyValueRow label="Execution ID" value={upload.executionId ?? "—"} />
    </Screen>
  );
}

function StatusBadge({ status }) {
  if (status === "DONE") return <Badge label="DONE" tone="success" />;
  if (status === "FAILED") return <Badge label="FAILED" tone="danger" />;
  if (status === "PROCESSING") return <Badge label="PROCESSING" tone="info" />;
  return <Badge label="IDLE" tone="neutral" />;
}

const styles = StyleSheet.create({
  // Artik tek flex cocuk degil (galeri karti eklendi) — flex:1 yerine dolgu.
  processing: { alignItems: "center", justifyContent: "center", gap: spacing.lg, paddingVertical: spacing.xl },
  processingCopy: { alignItems: "center", gap: spacing.sm },
  emptyCard: { marginTop: spacing.lg },
  sectionLabel: { letterSpacing: 1.32 },
});
