/**
 * SU AN KULLANILMIYOR — bkz. src/services/gallerySaver.js basligi.
 */
import { StyleSheet, View } from "react-native";

import { colors, spacing } from "../../theme";
import { KeyValueRow } from "../data/KeyValueRow";
import { Button } from "../primitives/Button";
import { Card, CardHeader } from "../primitives/Card";
import { Spinner } from "../primitives/Spinner";
import { Mono, Text } from "../primitives/Text";

/**
 * Kaydin telefon galerisine aktarilmasi.
 *
 * Sartname 1.4: kaydedilen MP4 hakemlerle Lifebox uzerinden paylasilacak.
 * Lifebox'in belgelenmis bir yukleme API'si olmadigi icin son adim elle
 * yapiliyor; bu kart dosyayi galeriye koyup kullaniciya nerede oldugunu soyler.
 *
 * Galeriye giren dosya backend'in remux ettigi MP4 — cihazdaki ham kayit
 * MPEG-TS ve galeri o konteyneri video olarak tanimiyor.
 */
export function GalleryExportCard({ gallery, onRetry }) {
  if (gallery.status === "IDLE") return null;

  if (gallery.status === "FAILED") {
    return (
      <Card tone="danger">
        <CardHeader label="GALERİYE KAYDET" badge="BAŞARISIZ" badgeTone="danger" />
        <Text variant="bodySm" color={colors.inkMuted}>
          {gallery.error}
        </Text>
        {/* Ham mesaj ve asama: teshis icin gerekli. Genel mesaj neyin
            bozuldugunu soylemiyor. */}
        {gallery.detail ? (
          <Mono variant="caption" color={colors.inkGhost}>
            {STAGE_LABEL[gallery.failedStage] ?? gallery.failedStage} · {gallery.detail}
          </Mono>
        ) : null}
        <Button title="Tekrar dene" variant="secondary" size="sm" onPress={onRetry} />
      </Card>
    );
  }

  if (gallery.status === "DONE") {
    return (
      <Card tone="success">
        <CardHeader label="GALERİYE KAYDEDİLDİ" badge="HAZIR" badgeTone="success" />
        <View style={styles.rows}>
          <KeyValueRow label="Dosya" value={gallery.fileName ?? "—"} />
          <KeyValueRow label="Boyut" value={`${(gallery.sizeBytes / 1048576).toFixed(1)} MB`} />
          <KeyValueRow label="Albüm" value="Teknofest" />
        </View>
      </Card>
    );
  }

  // PERMISSION | DOWNLOADING | SAVING
  return (
    <Card>
      <CardHeader label="GALERİYE KAYDET" badge={STAGE_BADGE[gallery.status]} badgeTone="neutral" />
      <View style={styles.pendingRow}>
        <Spinner size={16} />
        <Text variant="body">{STAGE_TEXT[gallery.status]}</Text>
      </View>
    </Card>
  );
}

/** Hata kartinda hangi asamada dusuldugunu yazmak icin. */
const STAGE_LABEL = {
  PERMISSION: "izin",
  DOWNLOADING: "indirme",
  SAVING: "galeriye ekleme",
};

const STAGE_BADGE = {
  PERMISSION: "İZİN",
  DOWNLOADING: "İNDİRİLİYOR",
  SAVING: "KAYDEDİLİYOR",
};

const STAGE_TEXT = {
  PERMISSION: "Galeri izni isteniyor…",
  DOWNLOADING: "MP4 backend'den indiriliyor…",
  SAVING: "Galeriye ekleniyor…",
};

const styles = StyleSheet.create({
  rows: { gap: spacing.sm },
  pendingRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
});
