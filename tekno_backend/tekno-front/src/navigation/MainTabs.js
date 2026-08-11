import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";

import { AppTabBar } from "../components";
import { AiResultScreen } from "../screens/ai/AiResultScreen";
import { HomeScreen } from "../screens/home/HomeScreen";
import { TraceScreen } from "../screens/trace/TraceScreen";

const Tab = createBottomTabNavigator();

/** Uc sekme: Home · AI Result · Trace (tasarimdaki alt bar). */
export function MainTabs() {
  return (
    <Tab.Navigator
      screenOptions={{ headerShown: false }}
      tabBar={(props) => <AppTabBar {...props} />}
      initialRouteName="Home"
    >
      <Tab.Screen name="Home" component={HomeScreen} options={{ title: "Ana Ekran" }} />
      <Tab.Screen name="AIResult" component={AiResultScreen} options={{ title: "AI Sonucu" }} />
      <Tab.Screen name="Trace" component={TraceScreen} options={{ title: "Trace" }} />
    </Tab.Navigator>
  );
}
