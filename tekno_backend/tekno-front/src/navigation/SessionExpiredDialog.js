import { Button, DialogModal } from "../components";
import { useAuth } from "../context/AuthContext";

/**
 * 06.1 · OTURUM SONA ERDİ
 * Token suresi dolunca veriler silinmez — yarismaci yeniden dogrulayip
 * kaldigi yerden devam eder.
 */
export function SessionExpiredDialog() {
  const { sessionExpired, reverify, signOut } = useAuth();

  return (
    <DialogModal
      visible={sessionExpired}
      dismissable={false}
      title="Oturum sona erdi"
      message="Doğrulanmış oturumun süresi doldu. Devam etmek için numaranızı yeniden doğrulamanız gerekiyor. Kaydedilen video ve AI sonucu korunur."
      code="AUTH-401 · token expired 20:00"
    >
      <Button title="Yeniden doğrula" onPress={reverify} />
      <Button title="Çıkış yap" variant="secondary" onPress={signOut} />
    </DialogModal>
  );
}
