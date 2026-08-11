import { VideoView, useVideoPlayer } from "expo-video";
import { StyleSheet, View } from "react-native";

import { colors, radius, spacing } from "../../theme";
import { Stat, StatRow } from "../data/KeyValueRow";
import { StripeSurface } from "../data/StripeSurface";
import { Card } from "../primitives/Card";
import { Mono, Text } from "../primitives/Text";
import { formatDuration } from "../../utils/format";
import { RULES } from "../../utils/constants";

/**
 * Oynatici karti (tasarim: 03.0 / 03.1).
 *
 * `streamUrl` verildiginde gercek HLS akisi oynatilir (expo-video). Oynatici
 * yalnizca gosterim icindir; diske yazma isini `hlsRecorder` ayri yurutur.
 * URL yoksa tasarimdaki yer tutucu yuzey gosterilir (demo modu).
 */
export function VideoStage({ title = "Teknofest yayını", rendition, elapsed, live = true, streamUrl = null }) {
  const highQuality = rendition.label === "1080p";

  const player = useVideoPlayer(streamUrl, (instance) => {
    if (!streamUrl) return;
    instance.loop = false;
    instance.muted = true; // sahnede ses istemiyoruz
    instance.play();
  });

  return (
    <Card padding={0} style={styles.card}>
      <View style={styles.stage}>
        {streamUrl ? (
          <VideoView
            style={StyleSheet.absoluteFill}
            player={player}
            contentFit="cover"
            nativeControls={false}
          />
        ) : (
          <StripeSurface style={StyleSheet.absoluteFill}>
            <Mono variant="caption" color={colors.inkPlaceholder}>
              {highQuality ? "video · faz2 playlist.m3u8" : "video · düşük çözünürlük"}
            </Mono>
          </StripeSurface>
        )}

        {live ? (
          <View style={[styles.tag, styles.tagLive]}>
            <Mono variant="badge" color={colors.white}>
              ● LIVE
            </Mono>
          </View>
        ) : null}

        <View style={[styles.tag, styles.tagQuality, { backgroundColor: highQuality ? colors.success : colors.accentText }]}>
          <Mono variant="badge" color={colors.white}>
            {rendition.label}
          </Mono>
        </View>

        <View style={styles.timeline}>
          <View
            style={[styles.timelineFill, { width: `${Math.min(100, (elapsed / RULES.recordingLimitSeconds) * 100)}%` }]}
          />
        </View>
      </View>

      <View style={styles.meta}>
        <View style={styles.metaHead}>
          <Text variant="strong">{title}</Text>
          <Mono variant="value" color={colors.inkFaint}>
            {formatDuration(elapsed)} / {formatDuration(RULES.recordingLimitSeconds)}
          </Mono>
        </View>
        <StatRow>
          <Stat label="Rendition" value={rendition.resolution} />
          <Stat label="Bitrate" value={rendition.bitrate} />
          {/* Buffer yerine codec: oynatmiyoruz, dosya indiriyoruz — "buffer"
              diye olculebilir bir sey yok. Codec playlist'teki CODECS'ten gelir. */}
          <Stat label="Codec" value={rendition.codec ?? "—"} />
        </StatRow>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { overflow: "hidden", gap: 0 },
  stage: { height: 196, width: "100%", backgroundColor: colors.ink },
  tag: { position: "absolute", top: 12, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 6 },
  tagLive: { left: 12, backgroundColor: colors.ink },
  tagQuality: { right: 12 },
  timeline: { position: "absolute", left: 0, right: 0, bottom: 0, height: 3, backgroundColor: "rgba(21,24,29,.15)" },
  timelineFill: { height: "100%", backgroundColor: colors.accent },
  meta: { padding: spacing.lg, gap: spacing.md, borderBottomLeftRadius: radius.card, borderBottomRightRadius: radius.card },
  metaHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
});
