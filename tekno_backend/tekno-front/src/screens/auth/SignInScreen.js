import * as Clipboard from "expo-clipboard";
import { StyleSheet, View } from "react-native";

import {
  BottomSheet,
  Button,
  ButtonRow,
  Card,
  ErrorCard,
  LogPanel,
  Mono,
  PhoneField,
  ProgressBar,
  Screen,
  Spacer,
  StepItem,
  Text,
} from "../../components";
import { useAuth } from "../../context/AuthContext";
import { useBackendMode } from "../../hooks/useBackendMode";
import { openWifiSettings } from "../../services/networkService";
import { colors, spacing } from "../../theme";

/**
 * 01.1 · GİRİŞ EKRANI / 01.2 · DOĞRULANIYOR / 01.3 · GİRİŞ BAŞARISIZ / 01.4 · WI-FI ENGELİ
 * Tek girdi, tek aksiyon. Durum degistikce ayni ekran icinde donusur —
 * yeni sayfa acilmaz, girilen numara korunur.
 */
export function SignInScreen() {
  const {
    phone,
    setPhone,
    session,
    logs,
    logsExpanded,
    toggleLogs,
    signIn,
    wifiBlockVisible,
    hideWifiBlock,
    dismissWifiBlock,
  } = useAuth();

  const isVerifying = session.status === "verifying";
  const hasFailed = session.status === "failed";

  const mode = useBackendMode();
  const copyTrace = () => Clipboard.setStringAsync(logs.map((line) => line.text).join("\n"));

  return (
    <Screen scroll={false} background={colors.card} contentStyle={styles.content}>
      <View style={styles.intro}>
        <Mono variant="label">{mode === "mock" ? "TARGET · MOCK" : "TARGET"}</Mono>
        <Text variant="display">{isVerifying ? "Doğrulanıyor…" : "Numaranızı doğrulayın"}</Text>
        <Text variant="body" color={colors.inkMuted}>
          {isVerifying
            ? "Bu adım genelde 2 saniyeden kısa sürer."
            : "Numaranız operatör ağı üzerinden doğrulanır. Size bir SMS kodu gönderilmez."}
        </Text>
      </View>

      {hasFailed ? (
        <ErrorCard
          title={session.error.title}
          message={session.error.message}
          code={`${session.error.code} · ${session.error.detail}`}
        />
      ) : null}

      {isVerifying ? (
        <VerificationProgress />
      ) : (
        <PhoneField
          value={phone}
          onChangeText={setPhone}
          invalid={hasFailed}
          // Mock modda dogrulama sahte gateway'e gidiyor ve yalnizca kendi test
          // numarasini kabul ediyor; gercek modda SIM'deki numara girilmeli.
          hint={
            mode === "mock"
              ? "Mock modu — test numarası: 539 000 00 20"
              : "SIM kartındaki numara ile aynı olmalıdır."
          }
        />
      )}

      {hasFailed ? (
        <ButtonRow>
          <Button title="Tekrar dene" onPress={signIn} style={styles.flex} />
          <Button title="⧉" variant="secondary" onPress={copyTrace} style={styles.copyButton} accessibilityLabel="İzi kopyala" />
        </ButtonRow>
      ) : (
        <Button title="Giriş yap" loadingTitle="Giriş yapılıyor…" loading={isVerifying} onPress={signIn} />
      )}

      <LogPanel
        lines={logs}
        expanded={logsExpanded}
        onToggle={toggleLogs}
        tone={hasFailed ? "danger" : "neutral"}
        style={hasFailed && styles.logsGrow}
      />

      <Spacer />

      <Mono variant="log" align="center" color={colors.inkGhost}>
        NUMBER VERIFICATION /verify{"\n"}OIDC AUTHORIZATION CODE · 3-LEGGED
      </Mono>

      {/* 01.4 — ekrani sifirlamaz, alt sayfa olarak gelir. */}
      <BottomSheet
        visible={wifiBlockVisible}
        onClose={hideWifiBlock}
        title="Hücresel veri gerekli"
        message="Numara doğrulama yalnızca operatör ağı üzerinden çalışır. Wi-Fi açıkken istek IP tabanlı doğrulamaya düşer ve reddedilir."
        code="NET-000 · transport=WIFI expected=CELLULAR"
      >
        <Button title="Wi-Fi ayarlarını aç" onPress={openWifiSettings} />
        <Button title="Kapattım — tekrar dene" variant="secondary" onPress={dismissWifiBlock} />
      </BottomSheet>
    </Screen>
  );
}

/** 01.2 — bekleme bos gecmiyor: alt adimlar sureleriyle listeleniyor. */
function VerificationProgress() {
  return (
    <Card style={styles.progressCard} padding={spacing.xl}>
      <StepItem label="Authorize isteği gönderildi" meta="—" state="done" />
      <StepItem label="Callback alındı" meta="—" state="done" />
      <StepItem label="POST /verify" meta="…" state="active" />
      <ProgressBar value={0.38} height={4} />
    </Card>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.xxl, gap: spacing.xxl },
  intro: { gap: spacing.sm },
  progressCard: { backgroundColor: colors.surface, gap: spacing.lg },
  flex: { flex: 1 },
  copyButton: { width: 56, paddingHorizontal: 0 },
  logsGrow: { borderColor: colors.dangerBorder },
});
