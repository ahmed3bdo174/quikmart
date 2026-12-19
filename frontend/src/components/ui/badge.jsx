// Small status/label pill. Variants styled via class-variance-authority;
// used by StatusBadge and inline tags across the app.
import { cva } from "class-variance-authority";
import { cn } from "@/lib/utils";

// cva() generates the class list per `variant` prop
const badgeVariants = cva(
  "inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap",
  {
    variants: {
      variant: {
        default: "border-transparent bg-primary text-primary-foreground",
        secondary: "border-transparent bg-secondary text-secondary-foreground",
        destructive:
          "border-transparent bg-destructive/10 text-destructive dark:bg-destructive/20",
        outline: "text-foreground",
      },
    },
    defaultVariants: { variant: "default" },
  }
);

// Thin styled <span>; all extra props (title, data-*, aria-*) pass through
export function Badge({ className, variant = "default", ...props }) {
  return (
    <span
      data-slot="badge"
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  );
}
