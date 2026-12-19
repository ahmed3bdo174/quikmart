// Styled text input matching the design system (same focus/invalid states
// as Button). `className` is merged last so callers can override.
import { cn } from "@/lib/utils";

// Shared class string for the input chrome
const baseClass =
  "flex h-9 w-full rounded-lg border border-input bg-transparent px-3 py-1 text-sm transition-colors outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:bg-input/30 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40";

export function Input({ className, ...props }) {
  return <input data-slot="input" className={cn(baseClass, className)} {...props} />;
}
