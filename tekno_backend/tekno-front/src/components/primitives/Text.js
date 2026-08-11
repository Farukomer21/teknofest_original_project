import { Text as RNText } from "react-native";

import { monoVariants, textVariants } from "../../theme";

/**
 * Arayuz metni. `variant` tipografi olceginden bir anahtar alir,
 * `color` yalnizca renk override eder — boylece ekranlarda ham fontSize kalmaz.
 */
export function Text({ variant = "body", color, align, style, children, ...rest }) {
  return (
    <RNText
      style={[textVariants[variant], color && { color }, align && { textAlign: align }, style]}
      {...rest}
    >
      {children}
    </RNText>
  );
}

/** Teknik veri (id, kod, olcum) icin IBM Plex Mono. */
export function Mono({ variant = "value", color, align, style, children, ...rest }) {
  return (
    <RNText
      style={[monoVariants[variant], color && { color }, align && { textAlign: align }, style]}
      {...rest}
    >
      {children}
    </RNText>
  );
}
