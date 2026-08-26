import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { QueryRequestError } from "@/core/query/query-request";

const mocks = vi.hoisted(() => ({ useQuery: vi.fn() }));
vi.mock("@tanstack/react-query", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tanstack/react-query")>()),
  useQuery: mocks.useQuery,
}));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
}));

import { AuditoriaQueryPage } from "./auditoria-query-page";

describe("AuditoriaQueryPage", () => {
  it("apresenta ausência de permissão sem oferecer nova tentativa", () => {
    mocks.useQuery.mockReturnValue({
      isPending: false,
      isError: true,
      error: new QueryRequestError("Acesso não autorizado.", 403),
    });

    render(<AuditoriaQueryPage />);

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Auditoria não disponível",
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Você não possui permissão para consultar a auditoria de Licitações.",
    );
    expect(
      screen.queryByRole("button", { name: "Tentar novamente" }),
    ).not.toBeInTheDocument();
  });
});
