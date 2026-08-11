import { StyleSheet } from "react-native";

import {
  Button,
  ButtonRow,
  Card,
  ErrorCard,
  InfoNote,
  KeyValueRow,
  RecordingCard,
  Screen,
  SpeedMeter,
  Text,
  VideoStage,
} from "../../components";
import { useQod } from "../../context/QodContext";
import { useStream } from "../../context/StreamContext";
import { AppScreenHeader } from "../shared/AppScreenHeader";
import { colors, spacing } from "../../theme";
import { formatDuration } from "../../utils/format";

/**
 * 03.0 · QOD AÇIK → 1080P / 03.1 · QOD KAPALI → 240P / 03.2 · KAYIT KESİLDİ
 * Kalite dususu hata degil bilgi; kayit kesintisi ise puani goruntuleyen
 * bir kurtarma ekranina donusur.
 */
export function StreamScreen({ navigation }) {
  const { retry: retryQod } = useQod();
  const {
    recording,
    rendition,
    capture,
    segment,
    streamUrl,
    bandwidth,
    progress,
    remainingSeconds,
    showDegradedNotice,
    acknowledgeDegraded,
    stopRecording,
    restartRecording,
  } = useStream();

  const interrupted = recording.status === "INTERRUPTED";
  /** Olculen hiz — karar oncesi olcum, sonrasi gercek indirme hizi. */
  const mbps = bandwidth?.mbps ? bandwidth.mbps.toFixed(1) : null;

  const header = <AppScreenHeader navigation={navigation} />;
  const goToUpload = () => navigation.navigate("Upload");

  const handleStop = () => {
    stopRecording();
    goToUpload();
  };

  if (interrupted) {
    return (
      <Screen header={header}>
        <ErrorCard
          title={recording.error.title}
          message={`Kayıt ${formatDuration(recording.elapsed)}'de kesildi. ${recording.error.message}`}
          code={`${recording.error.code} · ${recording.error.detail}`}
        >
          <Card padding={spacing.lg} style={styles.recovery}>
            <KeyValueRow label="Kaydedilen" value={`${formatDuration(recording.elapsed)} · ${capture.sizeMb} MB`} />
            <KeyValueRow label="Dosya" value={capture.fileName} />
          </Card>
          <Button title="Elimdeki parçayı yükle" onPress={goToUpload} size="md" />
          <Button title="Kaydı yeniden başlat" variant="secondary" size="md" onPress={restartRecording} />
        </ErrorCard>
      </Screen>
    );
  }

  if (recording.status === "STOPPED") {
    return (
      <Screen header={header}>
        <VideoStage rendition={rendition} elapsed={recording.elapsed} live={false} streamUrl={streamUrl} />
        <Card padding={spacing.lg}>
          <Text variant="strong">Kayıt hazır</Text>
          <KeyValueRow label="Süre" value={formatDuration(recording.elapsed)} />
          <KeyValueRow label="Kalite" value={mbps ? `${capture.rendition} · ${mbps} Mbps` : capture.rendition} />
          <KeyValueRow label="Dosya" value={`${capture.fileName} · ${capture.sizeMb} MB`} />
          <Button title="Backend'e yükle" size="md" onPress={goToUpload} />
          <Button title="Yeniden kaydet" variant="secondary" size="sm" onPress={restartRecording} />
        </Card>
      </Screen>
    );
  }

  return (
    <Screen header={header}>
      <VideoStage rendition={rendition} elapsed={recording.elapsed} streamUrl={streamUrl} />

      {/* Canli indirme hizi — gercek baytlardan. */}
      <SpeedMeter mbps={progress.mbps} speeds={progress.speeds} expectedSamples={progress.batchesTotal} />

      {showDegradedNotice ? (
        <>
          <ErrorCard
            tone="warning"
            title={
              bandwidth?.reason === "SAFETY_DOWNGRADE"
                ? `Süre yetmeyecekti — 240p'ye dönüldü${mbps ? ` (${mbps} Mbps)` : ""}`
                : "QoD oturumu yok — 240p"
            }
            message={DEGRADED_MESSAGES[bandwidth?.reason] ?? DEGRADED_MESSAGES.QOD_OFF}
            code={`rendition=240p · ${bandwidth?.reason ?? "QOD_OFF"}`}
          />
          <Card padding={spacing.lg}>
            <Text variant="bodySm" color={colors.inkMuted}>
              Kayda bu kalitede devam edilebilir; AI çıktısı düşük çözünürlükten üretilir.
            </Text>
            <ButtonRow>
              <Button title="QoD'yi tekrar dene" variant="secondary" size="sm" onPress={retryQod} style={styles.flex} />
              <Button title="Kayda devam" size="sm" onPress={acknowledgeDegraded} style={styles.flex} />
            </ButtonRow>
          </Card>
        </>
      ) : (
        <>
          <RecordingCard elapsed={recording.elapsed} segment={segment} sizeMb={capture.sizeMb} onStop={handleStop} />
          <InfoNote tone="warning" glyph="⏱">
            Kalan süre {formatDuration(remainingSeconds)}. Süre dolduğunda kayıt otomatik kapatılır ve eldeki parça dışa
            aktarılır.
          </InfoNote>
        </>
      )}
    </Screen>
  );
}

/** 240p ile kaydedilirken gerekceye gore gosterilen aciklama. */
const DEGRADED_MESSAGES = {
  QOD_OFF:
    "QoD oturumu açılmadığı için düşük rendition seçildi. Şartname 4.2: dar bantta 1080p'yi zorlamak 5 dakikalık süreyi aşar.",
  SAFETY_DOWNGRADE:
    "1080p indirilirken hat, videoyu süreye sığdıramayacak kadar yavaşladı. Tam başarısızlık yerine kayıt 240p ile baştan alındı.",
};

const styles = StyleSheet.create({
  recovery: { backgroundColor: colors.surface, gap: spacing.sm + 1 },
  flex: { flex: 1 },
});
