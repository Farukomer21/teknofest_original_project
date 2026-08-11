import {
  IBMPlexMono_400Regular,
  IBMPlexMono_500Medium,
  IBMPlexMono_600SemiBold,
} from "@expo-google-fonts/ibm-plex-mono";
import {
  SpaceGrotesk_400Regular,
  SpaceGrotesk_500Medium,
  SpaceGrotesk_600SemiBold,
  SpaceGrotesk_700Bold,
  useFonts,
} from "@expo-google-fonts/space-grotesk";
import { StatusBar } from "expo-status-bar";
import { View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { AppProviders } from "./src/context/AppProviders";
import { RootNavigator } from "./src/navigation/RootNavigator";
import { colors } from "./src/theme";

/**
 * Open Gateway Demo — Teknofest finali canli demo uygulamasi.
 * Tipografi tasarim dokumanindaki iki aileye dayanir: Space Grotesk + IBM Plex Mono.
 */
export default function App() {
  const [fontsLoaded] = useFonts({
    SpaceGrotesk_400Regular,
    SpaceGrotesk_500Medium,
    SpaceGrotesk_600SemiBold,
    SpaceGrotesk_700Bold,
    IBMPlexMono_400Regular,
    IBMPlexMono_500Medium,
    IBMPlexMono_600SemiBold,
  });

  if (!fontsLoaded) {
    return <View style={{ flex: 1, backgroundColor: colors.paper }} />;
  }

  return (
    <SafeAreaProvider>
      <AppProviders>
        <StatusBar style="dark" backgroundColor={colors.card} />
        <RootNavigator />
      </AppProviders>
    </SafeAreaProvider>
  );
}
