// Shared TanStack Query client with sensible defaults for this app:
// short stale time, exponential-backoff retries only for network/5xx
// failures, and no retries on mutations (they're user-initiated writes).
import { QueryClient } from "@tanstack/react-query";
const MAX_QUERY_RETRIES = 2;
// ApiClientError exposes `status`; axios errors expose `response.status`
const getErrorStatus = (error) => error?.status ?? error?.response?.status ?? 0;
// Retry only transient failures: network errors (0) and server errors (5xx)
export const shouldRetryQuery = (failureCount, error) => {
  const status = getErrorStatus(error);
  const isRetryable = status === 0 || status >= 500;
  return isRetryable && failureCount < MAX_QUERY_RETRIES;
};
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Data is fresh for 1 min; kept in cache 5 min after last use
      staleTime: 60 * 1000,
      gcTime: 5 * 60 * 1000,
      retry: shouldRetryQuery,
      // Exponential backoff capped at 8s between retries
      retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 8000),
      refetchOnWindowFocus: false,
      refetchOnReconnect: true,
    },
    mutations: {
      // Never auto-retry writes — a retried POST could double-charge etc.
      retry: false,
    },
  },
});