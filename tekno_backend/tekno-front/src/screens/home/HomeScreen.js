import { StyleSheet, View } from "react-native";

import {
  BandwidthCard,
  Button,
  Card,
  Mono,
  QodCard,
  Screen,
  SessionCard,
  SessionStrip,
  StreamSourceCard,
} from "../../components";
import { useAuth } from "../../context/AuthContext";
import { useQod } from "../../context/QodContext";
import { useStream } from "../../context/StreamContext";
import { useStreamSource } from "../../context/StreamSourceContext";
import { AppScreenHeader } from "../shared/AppScreenHeader";
import { colors, spacing } from "../../theme";

/**
 * 02.0 · HOME / 02.1 · QOD AKTİF / 02.2 · QOD BAŞARISIZ / 02.3 · QOD BEKLEMEDE
 * Uc kart akis sirasinda: kimlik, ag, video. Sirasi gelmemis kart soluk —
 * bir sonraki adim her zaman belli.
 */
export function HomeScreen({ navigation }) {
  const { phoneDisplay, session } = useAuth();
  const { qod, remaining, samples, qodAt, settled, enable, release, retry, skip } = useQod();
  const { startSession } = useStream();
  const streamSource = useStreamSource();

  const teknofestLocked = qod.status === "REQUESTED";

  const handleStart = () => {
    startSession();
    navigation.navigate("Stream");
  };

  return (
    <Screen header={<AppScreenHeader navigation={navigation} />}>
      {/* QoD acildiginda oturum karti ince seride donusur, ekran nefes alir. */}
      {settled ? (
        <SessionStrip correlationId={session.correlationId} />
      ) : (
        <SessionCard phoneDisplay={phoneDisplay} flowId={session.flowId} correlationId={session.correlationId} />
      )}

      <QodCard qod={qod} remaining={remaining} onEnable={enable} onRelease={release} onRetry={retry} onContinue={skip} />

      {/* QoD'den once de sonra da gorunur: hakem farki burada okur. */}
      <BandwidthCard samples={samples} qodAt={qodAt} />

      {/* Yayin adresi elle giriliyor: final gunu farkli bir video yayinlanacak. */}
      <StreamSourceCard source={streamSource} />

      <Card muted={!settled} style={styles.teknofest}>
        <Button
          title="Yayını başlat"
          variant={settled ? "primary" : "quiet"}
          size="md"
          disabled={teknofestLocked}
          onPress={handleStart}
        />
      </Card>

      <View style={styles.hint}>
        <Mono variant="caption" color={colors.inkGhost}>
          {settled
            ? "Sonraki adım: yayını başlat ve kaydı al."
            : "Önce QoD oturumunu açın — 1080p rendition için gerekli."}
        </Mono>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  teknofest: { gap: spacing.md },
  hint: { paddingHorizontal: spacing.xs, paddingTop: spacing.xs },
});
