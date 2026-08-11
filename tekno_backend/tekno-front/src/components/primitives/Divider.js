import { View } from "react-native";

import { colors } from "../../theme";

export function Divider({ color = colors.lineSoft, style }) {
  return <View style={[{ height: 1, backgroundColor: color }, style]} />;
}

/** Kalan bosluğu doldurup alt bilesenleri ekranin dibine iter. */
export function Spacer() {
  return <View style={{ flex: 1 }} />;
}
