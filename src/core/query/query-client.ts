import { QueryClient } from "@tanstack/react-query";

export const PRIVATE_QUERY_STALE_TIME_MS = 5 * 60 * 1000;
export const PRIVATE_QUERY_GC_TIME_MS = 30 * 60 * 1000;

export function createPrivateQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: PRIVATE_QUERY_STALE_TIME_MS,
        gcTime: PRIVATE_QUERY_GC_TIME_MS,
        refetchOnWindowFocus: false,
        retry: 1,
      },
    },
  });
}
