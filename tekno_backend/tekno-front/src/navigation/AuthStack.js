import { createNativeStackNavigator } from "@react-navigation/native-stack";

import { BootScreen } from "../screens/auth/BootScreen";
import { SignInScreen } from "../screens/auth/SignInScreen";

const Stack = createNativeStackNavigator();

/** Dogrulama oncesi akis: acilis kontrolu → giris ekrani. */
export function AuthStack() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false, animation: "fade" }}>
      <Stack.Screen name="Boot" component={BootScreen} />
      <Stack.Screen name="SignIn" component={SignInScreen} />
    </Stack.Navigator>
  );
}
