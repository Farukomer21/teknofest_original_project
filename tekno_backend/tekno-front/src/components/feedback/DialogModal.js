import { Modal, StyleSheet, View } from "react-native";

import { colors, radius, shadows, spacing } from "../../theme";
import { Mono, Text } from "../primitives/Text";

/**
 * Ortalanmis kritik diyalog (tasarim: 06.1 "Oturum sona erdi").
 * Kapatilamaz olmasi gerektiginde `dismissable={false}` verilir.
 */
export function DialogModal({ visible, onClose, glyph = "⏱", title, message, code, dismissable = true, children }) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={dismissable ? onClose : undefined}
    >
      <View style={styles.backdrop}>
        <View style={styles.dialog}>
          <View style={styles.icon}>
            <Text variant="section" color={colors.accentText}>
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
  backdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xxxl,
  },
  dialog: {
    width: "100%",
    backgroundColor: colors.card,
    borderRadius: radius.sheet - 4,
    padding: spacing.xxl + 2,
    gap: spacing.lg,
    ...shadows.dialog,
  },
  icon: {
    width: 44,
    height: 44,
    borderRadius: radius.buttonLg,
    backgroundColor: colors.warningBg,
    alignItems: "center",
    justifyContent: "center",
  },
  copy: { gap: spacing.sm },
  actions: { gap: spacing.sm + 1 },
});
