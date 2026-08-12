"use client";

import { useState, type ReactNode } from "react";

import { QueryClientProvider } from "@tanstack/react-query";

import { createPrivateQueryClient } from "./query-client";

export function QueryProvider({ children }: { children: ReactNode }) {
  const [queryClient] = useState(createPrivateQueryClient);

  return (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}
