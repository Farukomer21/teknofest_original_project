import * as Clipboard from "expo-clipboard";
import { Pressable, StyleSheet, View } from "react-native";

import { colors, radius, spacing } from "../../theme";
import { KeyValueRow } from "../data/KeyValueRow";
import { Card, CardHeader } from "../primitives/Card";
import { Divider } from "../primitives/Divider";
import { Mono, Text } from "../primitives/Text";

/**
 * Hakemin karsilastiracagi parmak izleri.
 *
 * - AI imaji SHA256 (sartname 1.1 / 1.5): `docker inspect` ciktisi.
 * - results.json MD5: bize verilen bicim kurallarina (tek satir, bosluksuz,
 *   girintisiz) uygun kompakt serilestirme uzerinden.
 * - results.json ham dosya MD5: diske yazilan baytlarin hash'i. Girintili
 *   yazildigi icin kompakt olandan farkli; hakem dosyanin baytlarindan hash
 *   alirsa bu deger cikar, o yuzden gizlemiyoruz.
 *
 * Her deger TAM haliyle gosteriliyor ve kendi kopyalama dugmesi var —
 * kisaltilmis bir hash dogrulama icin ise yaramaz.
 */
export function ImageFingerprintCard({ info, results = null, compact = false }) {
  if (!info) return null;

  if (info.error) {
    return (
      <Card padding={spacing.lg}>
        <CardHeader label="AI İMAJI" badge="OKUNAMADI" badgeTone="danger" />
        <KeyValueRow label="İmaj" value={info.image ?? "—"} />
        <Mono variant="caption" color={colors.danger}>
          {info.error}
        </Mono>
      </Card>
    );
  }

  const sha = (info.sha256 ?? "").replace(/^sha256:/, "");

  return (
    <Card padding={spacing.lg}>
      <CardHeader label="AI İMAJI" badge="SHA256" badgeTone="neutral" />

      <CopyRow label="İmaj adı" value={info.image ?? "—"} mono={false} />
      {!compact && info.sizeBytes ? (
        <Text variant="tiny" color={colors.inkGhost}>
          {(info.sizeBytes / 1e9).toFixed(2)} GB
        </Text>
      ) : null}

      <CopyRow label="İmaj SHA256" value={sha} />

      {results?.md5 ? (
        <>
          <Divider />
          <Mono variant="label" color={colors.inkFaint}>
            RESULTS.JSON
          </Mono>

          <CopyRow
            label="MD5 (tek satır, boşluksuz)"
            value={results.md5}
            hint={`${results.compactBytes} bayt üzerinden`}
          />

          {results.fileMd5 && results.fileIsCompact === false ? (
            <CopyRow
              label="MD5 (diskteki ham dosya)"
              value={results.fileMd5}
              hint={`${results.fileBytes} bayt · girintili yazıldığı için üstteki değerden farklı`}
            />
          ) : null}
        </>
      ) : null}
    </Card>
  );
}

/**
 * Etiket + tam deger + kopyala. Degere dokunmak da kopyalar; sahnede kucuk
 * dugmeyi aramak zorunda kalmayin.
 */
function CopyRow({ label, value, hint, mono = true }) {
  const copy = () => Clipboard.setStringAsync(value);

  return (
    <View style={styles.row}>
      <View style={styles.rowHead}>
        <Text variant="tiny" color={colors.inkGhost}>
          {label}
        </Text>
        <Pressable onPress={copy} hitSlop={10}>
          <Mono variant="caption" color={colors.accentText}>
            kopyala
          </Mono>
        </Pressable>
      </View>

      <Pressable onPress={copy}>
        <View style={styles.valueBox}>
          {mono ? (
            <Mono variant="log" color={colors.ink}>
              {value}
            </Mono>
          ) : (
            <Text variant="bodySm" color={colors.ink}>
              {value}
            </Text>
          )}
        </View>
      </Pressable>

      {hint ? (
        <Text variant="tiny" color={colors.inkGhost}>
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { gap: 4 },
  rowHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  valueBox: {
    backgroundColor: colors.surface,
    borderRadius: radius.input,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
  },
});
