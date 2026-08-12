import { describe, expect, it } from "vitest";

import {
  PRIVATE_QUERY_GC_TIME_MS,
  PRIVATE_QUERY_STALE_TIME_MS,
  createPrivateQueryClient,
} from "./query-client";

describe("createPrivateQueryClient", () => {
  it("mantém leituras privadas frescas e disponíveis entre navegações", () => {
    const client = createPrivateQueryClient();
    const options = client.getDefaultOptions().queries;

    expect(options?.staleTime).toBe(PRIVATE_QUERY_STALE_TIME_MS);
    expect(options?.gcTime).toBe(PRIVATE_QUERY_GC_TIME_MS);
    expect(options?.refetchOnWindowFocus).toBe(false);
    expect(options?.retry).toBe(1);
  });
});
