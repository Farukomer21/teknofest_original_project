import { AppHeader } from "../../components";
import { useAuth } from "../../context/AuthContext";
import { useBackendMode } from "../../hooks/useBackendMode";

/**
 * Home / Stream / Upload ekranlarinin ortak ust bari.
 * Logoya uzun basmak sahne kontrol panelini acar.
 *
 * Geri tusu yalnizca yiginda geri gidilecek bir yer varsa cikar: Stream ve
 * Upload'da gorunur, sekmelerde (Home) gorunmez — Tabs yiginin ilk ekrani.
 */
export function AppScreenHeader({ navigation }) {
  const { phoneDisplay, signOut } = useAuth();
  const canGoBack = navigation.canGoBack();
  const mode = useBackendMode();

  return (
    <AppHeader
      phoneNumber={phoneDisplay}
      onSignOut={signOut}
      onOpenScenario={() => navigation.navigate("Scenario")}
      onBack={canGoBack ? () => navigation.goBack() : undefined}
      mode={mode}
    />
  );
}
