// Shared loading/error UI for React Router: shown while lazy routes load and
// when a route throws.
import { isRouteErrorResponse, useRouteError } from "react-router-dom";

// Full-screen spinner used as HydrateFallback while lazy pages download
export function PageLoader() {
  return (
    <div className="flex min-h-screen items-center justify-center">
      <div className="size-8 animate-spin rounded-full border-4 border-muted border-t-primary" />
    </div>
  );
}

export function RouteError() {
  const error = useRouteError();
  // Router "not found" responses get friendlier copy than real crashes
  const isNotFound = isRouteErrorResponse(error) && error.status === 404;
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-2xl font-semibold">
        {isNotFound ? "Page not found" : "Something went wrong"}
      </h1>
      <a href="/" className="text-primary underline">
        Back to home
      </a>
    </div>
  );
}
