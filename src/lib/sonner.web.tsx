import { Toaster } from "sonner";

import { toastIcons, toastStyle, toastTitle } from "./toast-theme";

export { toast } from "sonner";

export function AppToaster({ id }: { id?: string }) {
  return (
    <Toaster
      id={id}
      position="top-right"
      theme="dark"
      duration={3500}
      visibleToasts={2}
      icons={toastIcons}
      toastOptions={{
        style: { ...toastStyle, ...toastTitle, gap: 12 },
      }}
    />
  );
}
