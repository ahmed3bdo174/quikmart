// Toast viewport wrapper around sonner's Toaster. Reads the ui store's theme
// so toasts match light/dark mode; "system" defers to sonner's own detection.
import { Toaster as SonnerToaster } from "sonner";
import { useUiStore } from "@/stores/ui.store";

export function Toaster(props) {
  const theme = useUiStore((state) => state.theme);
  return (
    // richColors/position are passed by the caller (Providers sets them)
    <SonnerToaster
      theme={theme === "system" ? undefined : theme}
      className="toaster group"
      {...props}
    />
  );
}
