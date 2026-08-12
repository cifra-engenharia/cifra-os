import { render, screen } from "@testing-library/react";
import { useQueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";

import { QueryProvider } from "./query-provider";

function Consumer() {
  const client = useQueryClient();
  return <span>{client ? "cache disponível" : "sem cache"}</span>;
}

describe("QueryProvider", () => {
  it("disponibiliza um QueryClient aos módulos privados", () => {
    render(
      <QueryProvider>
        <Consumer />
      </QueryProvider>,
    );

    expect(screen.getByText("cache disponível")).toBeInTheDocument();
  });
});
