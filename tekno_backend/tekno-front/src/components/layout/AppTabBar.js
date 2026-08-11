import Ionicons from "@expo/vector-icons/Ionicons";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { colors, fonts, spacing } from "../../theme";
import { Text } from "../primitives/Text";

/**
 * Sekme ikonlari. Secili sekme dolu, digerleri ince cizgi — renk farkina ek
 * olarak bicim farki da var, boylece hangi sekmede oldugunuz tek bakista belli.
 */
const ICONS = {
  Home: { active: "home", idle: "home-outline" },
  AIResult: { active: "sparkles", idle: "sparkles-outline" },
  Trace: { active: "receipt", idle: "receipt-outline" },
};

/**
 * React Navigation'in varsayilan tab bar'i yerine tasarimdaki uc sekmeli bar.
 */
export function AppTabBar({ state, descriptors, navigation }) {
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, spacing.lg) }]}>
      {state.routes.map((route, index) => {
        const focused = state.index === index;
        const { options } = descriptors[route.key];
        const label = options.title ?? route.name;
        const icon = ICONS[route.name];

        const onPress = () => {
          const event = navigation.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
          if (!focused && !event.defaultPrevented) {
            navigation.navigate(route.name);
          }
        };

        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            accessibilityLabel={label}
            onPress={onPress}
            style={styles.tab}
          >
            <Ionicons
              name={focused ? icon.active : icon.idle}
              size={22}
              color={focused ? colors.ink : colors.inkGhost}
            />
            <Text
              variant="tiny"
              color={focused ? colors.ink : colors.inkGhost}
              style={focused && { fontFamily: fonts.semibold }}
            >
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    borderTopWidth: 1,
    borderTopColor: colors.lineSoft,
    backgroundColor: colors.card,
    paddingTop: spacing.sm + 2,
  },
  tab: { flex: 1, alignItems: "center", gap: 5 },
});
