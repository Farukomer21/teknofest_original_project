import { useEffect } from "react";

import {
  BackendHealthCard,
  Button,
  Card,
  ErrorCard,
  InfoNote,
  KeyValueRow,
  ProgressBar,
  Screen,
  Spacer,
  Text,
  UploadCard,
  UploadPipelineCard,
} from "../../components";
import { usePipeline } from "../../context/PipelineContext";
import { useStream } from "../../context/StreamContext";
import { AppScreenHeader } from "../shared/AppScreenHeader";
import { colors, spacing } from "../../theme";
import { formatDuration } from "../../utils/format";

/**
 * 04.0 · BACKEND'E YÜKLEME / 04.1 · YÜKLEME HATASI
 * Yukleme tek ilerleme cubugu degil, dort adimli bir hat.
 * Hata halinde chunk'li yukleme sayesinde bastan baslamak zorunlu degil.
 */
export function UploadScreen({ navigation }) {
  const { capture } = useStream();
  const {
    upload,
    stages,
    stageIndex,
    health,
    backendReachable,
    startInference,
    startUpload,
    resumeUpload,
    restartUpload,
    cancelUpload,
  } = usePipeline();

  const header = <AppScreenHeader navigation={navigation} />;
  const file = { ...capture, durationLabel: formatDuration(capture.durationSeconds) };

  // Ekrana gelindiginde yukleme kendiliginden baslar; kullanici tekrar tiklamaz.
  useEffect(() => {
    if (upload.status === "IDLE") startUpload();
  }, [startUpload, upload.status]);

  const handleCancel = () => {
    cancelUpload();
    navigation.goBack();
  };

  if (upload.status === "FAILED") {
    return (
      <Screen header={header}>
        <ErrorCard
          title={upload.error.title}
          message={upload.error.message}
          code={`${upload.error.code} · ${upload.error.detail}`}
        >
          <ProgressBar value={upload.progress} color={colors.dangerBorder} />
          <Button title="Kaldığı yerden devam et" size="md" onPress={resumeUpload} />
          <Button title="Baştan yükle" variant="secondary" size="md" onPress={restartUpload} />
        </ErrorCard>

        <BackendHealthCard samples={health} reachable={backendReachable} />

        <Spacer />

        <InfoNote tone="warning" glyph="↓">
          MP4 backend'de duruyor. Laptop tarayıcısından
          http://34.21.119.130:8080/api/video/latest/mp4 adresinden indirip Lifebox'a yükleyebilirsiniz.
        </InfoNote>
      </Screen>
    );
  }

  if (upload.status === "DONE") {
    return (
      <Screen header={header}>
        <Card padding={spacing.lg}>
          <Text variant="strong">Yükleme tamamlandı</Text>
          <KeyValueRow label="Execution ID" value={upload.executionId ?? "—"} />
          <KeyValueRow label="Dosya" value={`${file.fileName} · ${file.sizeMb} MB`} />
          {/* Inference otomatik baslamiyor: konteyneri bu dugme tetikliyor.
              5 dakikalik pencere (sartname 1.4) burada kapaniyor — MP4 hazir. */}
          <Button
            title="AI analizini başlat"
            size="md"
            onPress={() => {
              startInference();
              navigation.navigate("Tabs", { screen: "AIResult" });
            }}
          />
        </Card>
        <UploadPipelineCard stages={stages} activeIndex={stages.length} />
      </Screen>
    );
  }

  return (
    <Screen header={header}>
      <UploadCard capture={file} progress={upload.progress} onCancel={handleCancel} />
      <UploadPipelineCard stages={stages} activeIndex={stageIndex} />
      <Spacer />
      <InfoNote>Yükleme bitince MP4 hazır olur. AI analizini siz başlatacaksınız.</InfoNote>
    </Screen>
  );
}
