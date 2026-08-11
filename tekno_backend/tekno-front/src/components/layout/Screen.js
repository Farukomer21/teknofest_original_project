import { ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { colors, spacing } from "../../theme";

/**
 * Tum ekranlarin ortak kabugu: guvenli alan + kagit zemin.
 * `header` tam genislikte, kaydirilmayan ust bar icindir (AppHeader / TabHeader).
 * `scroll` false verildiginde icerik flex ile dikey yerlesir (giris/bekleme ekranlari).
 */
export function Screen({
  children,
  header,
  scroll = true,
  background = colors.surface,
  edges = ["top"],
  contentStyle,
}) {
  const Body = scroll ? ScrollView : View;
  const bodyProps = scroll
    ? { contentContainerStyle: [styles.content, contentStyle], showsVerticalScrollIndicator: false, style: styles.flex }
    : { style: [styles.flexContent, contentStyle] };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: header ? colors.card : background }]} edges={edges}>
      {header}
      <View style={[styles.flex, { backgroundColor: background }]}>
        <Body {...bodyProps}>{children}</Body>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  content: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxxl },
  flexContent: { flex: 1, padding: spacing.lg, gap: spacing.md },
});
