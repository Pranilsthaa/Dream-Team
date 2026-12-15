import { CircleCheck, CircleX, Info } from "lucide-react-native";

import { theme } from "@/constants/theme";

const { colors, fonts, radius } = theme;

export const toastColors = {
  success: colors.accent,
  error: "#FF978D",
  info: "#89D5FF",
};

export const toastIcons = {
  success: <CircleCheck size={20} color={toastColors.success} />,
  error: <CircleX size={20} color={toastColors.error} />,
  info: <Info size={20} color={toastColors.info} />,
};

export const toastStyle = {
  backgroundColor: colors.deep,
  borderColor: colors.secondaryBorder,
  borderRadius: radius.field,
  borderWidth: 1,
  padding: 14,
};

export const toastTitle = {
  color: colors.text,
  fontFamily: fonts.label,
  fontSize: 15,
};
