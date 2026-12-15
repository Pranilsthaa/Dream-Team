import { Toaster } from "sonner-native";

import { theme } from "@/constants/theme";
import { toastColors, toastIcons, toastStyle, toastTitle } from "./toast-theme";

export { toast } from "sonner-native";

export function AppToaster({ id }: { id?: string }) {
  return (
    <Toaster
      id={id}
      fullWindowOverlay={!id}
      offset={id ? 8 : undefined}
      swipeToDismissDirection={id ? "left" : "up"}
      position="top-center"
      theme="dark"
      duration={3500}
      visibleToasts={2}
      icons={toastIcons}
      toastOptions={{
        style: {
          ...toastStyle,
          maxWidth: theme.size.contentMaxWidth,
          alignSelf: "center",
          width: "92%",
        },
        toastContentStyle: { gap: 10 },
        titleStyle: { ...toastTitle, fontWeight: "normal" },
        success: { borderColor: toastColors.success },
        error: { borderColor: toastColors.error },
        info: { borderColor: toastColors.info },
      }}
    />
  );
}
