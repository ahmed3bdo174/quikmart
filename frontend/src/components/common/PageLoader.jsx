// Centered spinner used for in-page loading states (smaller scope than the
// full-screen routeFallbacks PageLoader).
export default function PageLoader() {
  return (
    <div
      role="status"
      aria-label="Loading"
      className="flex min-h-[60vh] items-center justify-center"
    >
      <div className="size-8 animate-spin rounded-full border-4 border-muted border-t-primary" />
    </div>
  );
}