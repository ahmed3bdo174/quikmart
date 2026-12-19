// Empty-state placeholder for lists/grids: dashed-border card with a title,
// optional description, and an optional CTA (button onClick or link href).
import { Button } from "@/components/ui/button";

export default function EmptyState({
  title = "Nothing here yet",
  description,
  actionLabel,
  onAction,
  actionTo,
}) {
  return (
    <div className="animate-page-enter flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed p-10 text-center">
      <h3 className="text-lg font-medium">{title}</h3>
      {description && (
        <p className="max-w-sm text-sm text-muted-foreground">{description}</p>
      )}
      {actionLabel &&
        // actionTo renders a link; onAction renders a button — exactly one
        // should be provided
        (actionTo ? (
          <Button asChild>
            <a href={actionTo}>{actionLabel}</a>
          </Button>
        ) : (
          <Button onClick={onAction}>{actionLabel}</Button>
        ))}
    </div>
  );
}
