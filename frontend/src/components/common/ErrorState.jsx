// Error-state placeholder shown when a query fails: message plus optional
// "Try again" retry button.
import { Button } from "@/components/ui/button";

export default function ErrorState({
  title = "Something went wrong",
  description = "We couldn't load this content. Please try again.",
  onRetry,
}) {
  return (
    <div className="animate-page-enter flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed p-10 text-center">
      <h3 className="text-lg font-medium">{title}</h3>
      <p className="max-w-sm text-sm text-muted-foreground">{description}</p>
      {onRetry && (
        <Button variant="outline" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}
