import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";

import { AuthStack } from "./AuthStack";
import { MainTabs } from "./MainTabs";
import { SessionExpiredDialog } from "./SessionExpiredDialog";
import { useAuth } from "../context/AuthContext";
import { ContainerLogsScreen } from "../screens/ai/ContainerLogsScreen";
import { ScenarioScreen } from "../screens/settings/ScenarioScreen";
import { StreamScreen } from "../screens/stream/StreamScreen";
import { UploadScreen } from "../screens/upload/UploadScreen";
import { colors } from "../theme";

const Stack = createNativeStackNavigator();

const navigationTheme = {
  dark: false,
  colors: {
    primary: colors.ink,
    background: colors.surface,
    card: colors.card,
    text: colors.ink,
    border: colors.line,
    notification: colors.accent,
  },
  fonts: {
    regular: { fontFamily: "SpaceGrotesk_400Regular", fontWeight: "400" },
    medium: { fontFamily: "SpaceGrotesk_500Medium", fontWeight: "500" },
    bold: { fontFamily: "SpaceGrotesk_600SemiBold", fontWeight: "600" },
    heavy: { fontFamily: "SpaceGrotesk_700Bold", fontWeight: "700" },
  },
};

/**
 * Dogrulanmadan uygulamaya girilemez; dogrulandiktan sonra sekmeler acilir.
 * Stream ve Upload sekme degil, Home'dan tiklanarak acilan yigin ekranlaridir.
 */
export function RootNavigator() {
  const { isVerified } = useAuth();

  return (
    <NavigationContainer theme={navigationTheme}>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {isVerified ? (
          <Stack.Group>
            <Stack.Screen name="Tabs" component={MainTabs} />
            <Stack.Screen name="Stream" component={StreamScreen} />
            <Stack.Screen name="Upload" component={UploadScreen} />
            <Stack.Group screenOptions={{ presentation: "modal" }}>
              <Stack.Screen name="Scenario" component={ScenarioScreen} />
              <Stack.Screen name="ContainerLogs" component={ContainerLogsScreen} />
            </Stack.Group>
          </Stack.Group>
        ) : (
          <Stack.Screen name="Auth" component={AuthStack} />
        )}
      </Stack.Navigator>

      {/* 06.1 — ekranlarin uzerinde durur, arkadaki veriler silinmez. */}
      <SessionExpiredDialog />
    </NavigationContainer>
  );
}
