import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";

import { Mono, Screen, StepItem, Text } from "../../components";
import { useAuth } from "../../context/AuthContext";
import { TRANSPORT } from "../../services/networkService";
import { colors, radius, spacing } from "../../theme";

/**
 * 01.0 · AÇILIŞ
 * Uygulama acilirken tasiyici yolu kontrol edilir. Sonuc ne olursa olsun
 * giris ekranina gecilir; Wi-Fi engeli orada alt sayfa olarak gosterilir.
 */
export function BootScreen({ navigation }) {
  const { checkTransport } = useAuth();
  const [checks, setChecks] = useState({ cellular: "active", wifi: "pending", gateway: "pending" });

  useEffect(() => {
    let cancelled = false;

    async function run() {
      const transport = await checkTransport();
      if (cancelled) return;

      setChecks({
        cellular: transport === TRANSPORT.CELLULAR ? "done" : "failed",
        wifi: transport === TRANSPORT.WIFI ? "failed" : "done",
        gateway: "active",
      });

      setTimeout(() => {
        if (!cancelled) navigation.replace("SignIn");
      }, 900);
    }

    run();
    return () => {
      cancelled = true;
    };
  }, [checkTransport, navigation]);

  return (
    <Screen scroll={false} background={colors.card} contentStyle={styles.content}>
      <View style={styles.logo}>
        <Text variant="title" color={colors.ink}>
          ◈
        </Text>
      </View>

      <View style={styles.copy}>
        <Text variant="title" align="center">
          Güvenli bağlantı hazırlanıyor
        </Text>
        <Text variant="bodySm" color={colors.inkFaint} align="center">
          Doğrulama mobil veri üzerinden yapılır.{"\n"}Wi-Fi kapalı olmalıdır.
        </Text>
      </View>

      <View style={styles.checks}>
        <CheckRow label="Hücresel veri aktif" meta="5G" state={checks.cellular} />
        <CheckRow label="Wi-Fi kapalı" meta={checks.wifi === "done" ? "OK" : "AÇIK"} state={checks.wifi} />
        <CheckRow label="Operatör ağı çözümleniyor" meta="…" state={checks.gateway} />
      </View>

    </Screen>
  );
}

function CheckRow({ label, meta, state }) {
  return (
    <View style={styles.checkRow}>
      <StepItem label={label} meta={meta} state={state === "active" ? "active" : state} size={16} />
    </View>
  );
}

const styles = StyleSheet.create({
  content: { justifyContent: "center", alignItems: "center", gap: spacing.xxxl + 10, padding: spacing.xxxl },
  logo: {
    width: 62,
    height: 62,
    borderRadius: radius.card,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  copy: { gap: spacing.sm, alignItems: "center" },
  checks: { width: "100%", gap: spacing.sm },
  checkRow: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.buttonLg,
    paddingVertical: spacing.md + 2,
    paddingHorizontal: spacing.lg,
  },
});
