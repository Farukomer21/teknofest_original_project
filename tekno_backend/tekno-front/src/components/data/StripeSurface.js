import { StyleSheet, View } from "react-native";

import { colors } from "../../theme";

/**
 * Tasarimdaki cizgili video/goruntu yer tutucusu (repeating-linear-gradient karsiligi).
 * Ek bagimlilik gerektirmesin diye dondurulmus View'larla ciziliyor.
 */
export function StripeSurface({ children, stripeWidth = 10, style }) {
  const stripes = Array.from({ length: 40 });
  return (
    <View style={[styles.container, style]}>
      <View style={styles.stripes} pointerEvents="none">
        {stripes.map((_, index) => (
          <View
            key={index}
            style={{
              width: stripeWidth,
              height: "300%",
              backgroundColor: index % 2 === 0 ? colors.placeholderA : colors.placeholderB,
            }}
          />
        ))}
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    overflow: "hidden",
    backgroundColor: colors.placeholderA,
    alignItems: "center",
    justifyContent: "center",
  },
  stripes: {
    ...StyleSheet.absoluteFillObject,
    flexDirection: "row",
    transform: [{ rotate: "45deg" }, { scale: 2 }],
  },
});
