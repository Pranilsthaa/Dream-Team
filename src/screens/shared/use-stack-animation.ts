import { Platform } from "react-native";
import { useReducedMotion } from "react-native-reanimated";

export function useStackAnimation() {
  const reducedMotion = useReducedMotion();
  if (reducedMotion) return "none";
  // Keep the native interactive back gesture on iOS.
  return Platform.OS === "android" ? "fade" : "default";
}
