import { StyleSheet, View } from "react-native";

import { colors, radius, spacing } from "../../theme";
import { KeyValueRow } from "../data/KeyValueRow";
import { Dot } from "../primitives/Badge";
import { Card, CardHeader } from "../primitives/Card";
import { Divider } from "../primitives/Divider";
import { Mono, Text } from "../primitives/Text";
import { shortId } from "../../utils/format";

/** Dogrulanmis oturum karti (tasarim: 02.0). */
export function SessionCard({ phoneDisplay, flowId, correlationId }) {
  return (
    <Card>
      <CardHeader label="OTURUM" badge="DOĞRULANDI" badgeTone="success" />
      <Mono variant="metric" style={styles.phone}>
        {phoneDisplay}
      </Mono>
      <Divider />
      <View style={styles.rows}>
        <KeyValueRow label="Flow ID" value={flowId ?? "—"} />
        <KeyValueRow label="Correlation ID" value={correlationId ?? "—"} />
      </View>
    </Card>
  );
}

/** QoD acikken ustte duran ince oturum seridi (tasarim: 02.1). */
export function SessionStrip({ correlationId }) {
  return (
    <View style={styles.strip}>
      <Dot color={colors.success} />
      <Text variant="bodySm" style={styles.stripLabel}>
        Doğrulanmış oturum aktif
      </Text>
      <Mono variant="caption">{shortId(correlationId)}</Mono>
    </View>
  );
}

const styles = StyleSheet.create({
  phone: { fontSize: 21, lineHeight: 27 },
  rows: { gap: spacing.sm },
  strip: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md - 1,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.card - 2,
    paddingVertical: spacing.md + 1,
    paddingHorizontal: spacing.lg,
  },
  stripLabel: { flex: 1 },
});
