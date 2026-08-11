import { useEffect, useRef } from "react";
import { Animated, Easing } from "react-native";

import { colors } from "../../theme";

/**
 * Tasarimdaki "ustu acik halka" spinner. Animated ile donduruluyor,
 * boylece ActivityIndicator'un platform gorunumune bagli kalmiyoruz.
 */
export function Spinner({ size = 16, color = colors.accentDeep, thickness = 2, track = "transparent" }) {
  const rotation = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(rotation, {
        toValue: 1,
        duration: 900,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    );
    loop.start();
    return () => loop.stop();
  }, [rotation]);

  const spin = rotation.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] });

  return (
    <Animated.View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        borderWidth: thickness,
        borderColor: color,
        borderTopColor: track,
        transform: [{ rotate: spin }],
      }}
    />
  );
}
