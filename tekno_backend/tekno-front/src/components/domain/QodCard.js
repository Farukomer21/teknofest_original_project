import { StyleSheet, View } from "react-native";

import { colors, spacing } from "../../theme";
import { KeyValueRow, Stat, StatRow } from "../data/KeyValueRow";
import { ErrorCard } from "../feedback/ErrorCard";
import { InfoNote } from "../feedback/InfoNote";
import { ProgressBar } from "../feedback/ProgressBar";
import { Button, ButtonRow } from "../primitives/Button";
import { Card, CardHeader } from "../primitives/Card";
import { Divider } from "../primitives/Divider";
import { Spinner } from "../primitives/Spinner";
import { Mono, Text } from "../primitives/Text";
import { QOD, RULES } from "../../utils/constants";
import { formatDuration } from "../../utils/format";

/**
 * QoD kartinin dort hali tek bilesende (tasarim: 02.0 IDLE, 02.3 REQUESTED,
 * 02.1 AVAILABLE, 02.2 UNAVAILABLE). Ekran yalnizca durumu ve aksiyonlari verir.
 */
export function QodCard({ qod, remaining, onEnable, onRelease, onRetry, onContinue }) {
  if (qod.status === "REQUESTED") return <QodRequested attempt={qod.attempt} />;
  if (qod.status === "ACTIVE") return <QodActive qod={qod} remaining={remaining} onRelease={onRelease} />;
  if (qod.status === "UNAVAILABLE") return <QodUnavailable error={qod.error} onRetry={onRetry} onContinue={onContinue} />;
  return <QodIdle onEnable={onEnable} />;
}

function QodIdle({ onEnable }) {
  return (
    <Card>
      <CardHeader label="QOD OTURUMU" badge="IDLE" badgeTone="neutral" />
      <Text variant="bodySm" color={colors.inkMuted}>
        Cihazın tüm indirme trafiği için hızlandırma oturumu açar.
      </Text>
      <StatRow gap={spacing.xxl + 2}>
        <Stat label="Profil" value={QOD.profile} />
        <Stat label="Kapsam" value={QOD.scope} />
      </StatRow>
      <Button title="QoD oturumu aç" variant="accent" size="md" onPress={onEnable} />
    </Card>
  );
}

function QodRequested({ attempt }) {
  return (
    <Card>
      <CardHeader label="QOD OTURUMU" badge="REQUESTED" badgeTone="warning" />
      <View style={styles.pendingRow}>
        <Spinner size={16} />
        <Text variant="body">Oturum oluşturuluyor…</Text>
      </View>
      <ProgressBar value={attempt / RULES.qodPollAttempts} height={4} />
      <Mono variant="log">
        POST /sessions{"\n"}
        qosProfile={QOD.profile}{"\n"}
        applicationServer.ipv4Address={QOD.scope}
      </Mono>
      <Text variant="tiny" color={colors.inkGhost}>
        {attempt}/{RULES.qodPollAttempts}
      </Text>
    </Card>
  );
}

/**
 * Oturum acildi. Kartta yalnizca API yanitindan gelen degerler var —
 * bant genisligi egrisi ayri karta tasindi (BandwidthCard), cunku QoD'den
 * once de gorunmesi gerekiyor.
 */
function QodActive({ qod, remaining, onRelease }) {
  return (
    <Card tone="success">
      <CardHeader label="QOD OTURUMU" badge={qod.qosStatus ?? "—"} badgeTone="success" />

      <View style={styles.metricRow}>
        <View style={styles.metricLeft}>
          <Text variant="tiny">Kalan süre</Text>
          <Mono variant="metric">{formatDuration(remaining)}</Mono>
        </View>
      </View>

      <Divider />
      <View style={styles.rows}>
        <KeyValueRow label="Session ID" value={qod.sessionId ?? "—"} />
        <KeyValueRow label="qosProfile" value={qod.qosProfile ?? "—"} />
        <KeyValueRow label="duration" value={qod.duration ? `${qod.duration} sn` : "—"} />
        {/* API ne dondurduyse o. Turkcell'in surumunde oturum durumunu
            sorgulayacak bir uc olmadigi icin bunu guncelleyemiyoruz. */}
        <KeyValueRow label="qosStatus" value={qod.qosStatus ?? "—"} valueColor={colors.success} />
      </View>

      <Mono variant="caption" color={colors.inkGhost}>
        qosStatus API yanıtından gelir; şebeke oturumu kurduğunda AVAILABLE olur.
        Turkcell sürümünde sorgulama ucu bulunmadığı için değer güncellenmez.
      </Mono>

      <Button title="Oturumu ekrandan kaldır" variant="quiet" size="sm" onPress={onRelease} />
    </Card>
  );
}

function QodUnavailable({ error, onRetry, onContinue }) {
  return (
    <View style={styles.stack}>
      <Card tone="danger">
        <CardHeader label="QOD OTURUMU" badge="UNAVAILABLE" badgeTone="danger" />
        <ErrorCard
          title={error?.title ?? "QoD oturumu açılamadı"}
          message={error?.message}
          code={`${error?.code} · ${error?.detail}`}
        />
        {/* Kural: QoD hatasi akisi durdurmaz — "Devam et" birincil aksiyon. */}
        <ButtonRow>
          <Button title="Tekrar dene" variant="secondary" size="sm" onPress={onRetry} style={styles.flex} />
          <Button title="Devam et →" variant="primary" size="sm" onPress={onContinue} style={styles.flex} />
        </ButtonRow>
      </Card>
      <InfoNote tone="warning">
        QoD olmadan bant genişliği düşük kalabilir. Video kaynağı otomatik olarak 240p rendition'a düşecek.
      </InfoNote>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.md },
  pendingRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  metricRow: { flexDirection: "row", alignItems: "flex-end", gap: spacing.lg },
  metricLeft: { flex: 1, gap: 3 },
  metricRight: { alignItems: "flex-end", gap: 3 },
  rows: { gap: spacing.sm },
  flex: { flex: 1 },
});
