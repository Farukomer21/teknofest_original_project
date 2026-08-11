import { Pressable, StyleSheet, TextInput, View } from "react-native";

import { colors, fonts, radius, spacing } from "../../theme";
import { Card } from "../primitives/Card";
import { Mono, Text } from "../primitives/Text";

/**
 * Yayin adresi girisi.
 *
 * Final gunu farkli bir video yayinlanacak; sartname yalnizca yolu
 * degistirecegi icin host sabit gosterilip yol yaziliyor. Boylece sahnede uzun
 * bir URL'i elle yazmak ve host'ta yazim hatasi yapmak gerekmiyor.
 *
 * Host'a uzun basmak kilidi acar ve tam URL yazilabilir — organizatorler
 * bambaska bir adres verirse elimiz baglanmasin.
 */
export function StreamSourceCard({ source }) {
  const { host, hostLocked, value, onChange, unlockHost, lockHost, isDefault, masterUrl } = source;

  return (
    <Card padding={spacing.lg} style={styles.card}>
      <View style={styles.head}>
        <Mono variant="label" color={colors.inkFaint}>
          YAYIN ADRESİ
        </Mono>
        {isDefault ? (
          <Mono variant="caption" color={colors.inkGhost}>
            faz 2 (varsayılan)
          </Mono>
        ) : (
          <Pressable onPress={source.reset} hitSlop={8}>
            <Mono variant="caption" color={colors.accentText}>
              varsayılana dön
            </Mono>
          </Pressable>
        )}
      </View>

      {hostLocked ? (
        <>
          {/* Uzun basmak kilidi acar; kisa dokunmada bir sey olmaz ki kazara
              tam URL moduna gecilmesin. */}
          <Pressable onLongPress={unlockHost} delayLongPress={700}>
            <Mono variant="caption" color={colors.inkMuted}>
              {host}/
            </Mono>
          </Pressable>
          <TextInput
            value={value}
            onChangeText={onChange}
            style={styles.input}
            placeholder="hls/…/playlist.m3u8"
            placeholderTextColor={colors.inkPlaceholder}
            autoCapitalize="none"
            autoCorrect={false}
            spellCheck={false}
            multiline
          />
        </>
      ) : (
        <>
          <View style={styles.head}>
            <Mono variant="caption" color={colors.accentText}>
              tam adres düzenleniyor
            </Mono>
            <Pressable onPress={lockHost} hitSlop={8}>
              <Mono variant="caption" color={colors.inkMuted}>
                kilitle
              </Mono>
            </Pressable>
          </View>
          <TextInput
            value={value}
            onChangeText={onChange}
            style={styles.input}
            placeholder="https://…/playlist.m3u8"
            placeholderTextColor={colors.inkPlaceholder}
            autoCapitalize="none"
            autoCorrect={false}
            spellCheck={false}
            multiline
          />
        </>
      )}

      {/* Kayda gidecek nihai adres — birlestirmede hata olursa burada gorunur. */}
      <Text variant="tiny" color={colors.inkGhost}>
        {masterUrl}
      </Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.sm },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  input: {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.input,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    fontFamily: fonts.mono,
    fontSize: 13,
    lineHeight: 19,
    color: colors.ink,
  },
});
