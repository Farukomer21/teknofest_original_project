import { Modal, Pressable, StyleSheet, View } from "react-native";

import { colors, radius, shadows, spacing } from "../../theme";
import { Mono, Text } from "../primitives/Text";

/**
 * Alt sayfa. Ekrani sifirlamaz — arkadaki icerik korunur (tasarim: 01.4 Wi-Fi engeli).
 */
export function BottomSheet({ visible, onClose, glyph = "⚠", tone = "warning", title, message, code, children }) {
  const iconPalette = tone === "warning" ? { bg: colors.warningBg, fg: colors.accentText } : { bg: colors.infoBg, fg: colors.info };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.backdrop}>
        <Pressable style={styles.dismissArea} onPress={onClose} accessibilityLabel="Kapat" />
        <View style={styles.sheet}>
          <View style={styles.grabber} />
          <View style={[styles.icon, { backgroundColor: iconPalette.bg }]}>
            <Text variant="section" color={iconPalette.fg}>
              {glyph}
            </Text>
          </View>
          <View style={styles.copy}>
            <Text variant="section">{title}</Text>
            <Text variant="body" color={colors.inkMuted}>
              {message}
            </Text>
            {code ? (
              <Mono variant="caption" color={colors.inkDisabled}>
                {code}
              </Mono>
            ) : null}
          </View>
          <View style={styles.actions}>{children}</View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: colors.overlay, justifyContent: "flex-end" },
  dismissArea: { flex: 1 },
  sheet: {
    backgroundColor: colors.card,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    borderTopWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: spacing.xxl,
    paddingTop: spacing.xxl,
    paddingBottom: spacing.xxxl + 10,
    gap: spacing.lg,
    ...shadows.sheet,
  },
  grabber: { width: 42, height: 4, borderRadius: radius.pill, backgroundColor: "#DEDACF", alignSelf: "center" },
  icon: { width: 44, height: 44, borderRadius: radius.buttonLg, alignItems: "center", justifyContent: "center" },
  copy: { gap: spacing.sm },
  actions: { gap: spacing.sm + 1 },
});
