import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

import { AuditoriaPageContent } from "./auditoria-page-content";
import type { AuditoriaQueryData } from "../auditoria.queries";

const base: AuditoriaQueryData = {
  items: [],
  total: 0,
  pagina: 1,
  totalPages: 1,
  filters: {
    inicio: null,
    fim: null,
    usuarioId: null,
    entidade: null,
    acao: null,
    contratoId: null,
    pagina: 1,
  },
  references: {
    usuarios: [
      {
        id: crypto.randomUUID(),
        nome: "Maria Gestora",
        email: "maria@example.test",
      },
    ],
    entidades: ["CLIENTE", "CONTRATO"],
    acoes: ["CRIACAO", "ATUALIZACAO"],
    contratos: [
      {
        id: crypto.randomUUID(),
        codigo: "ct-001",
        nomeFantasia: "Operação Agreste",
      },
    ],
  },
  canViewFinancial: false,
};

afterEach(cleanup);

describe("AuditoriaPageContent", () => {
  it("apresenta filtros suportados e o estado vazio", () => {
    render(<AuditoriaPageContent {...base} />);

    expect(
      screen.getByRole("heading", { name: "Auditoria" }),
    ).toBeInTheDocument();
    for (const label of [
      "Início",
      "Fim",
      "Usuário",
      "Entidade",
      "Operação",
      "Contrato",
    ])
      expect(screen.getByLabelText(label)).toBeInTheDocument();
    expect(
      screen.getByText("Nenhum evento de auditoria registrado"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/valores financeiros estão protegidos/i),
    ).toBeInTheDocument();
  });

  it("abre detalhes com valores anteriores e posteriores já sanitizados", async () => {
    const browserUser = userEvent.setup();
    render(
      <AuditoriaPageContent
        {...base}
        total={1}
        items={[
          {
            id: crypto.randomUUID(),
            entidade: "CONTRATO",
            entidadeId: crypto.randomUUID(),
            acao: "ATUALIZACAO",
            dadosAnteriores: {
              nomeFantasia: "Antigo",
              valorContratual: "DADO_FINANCEIRO_RESTRITO",
            },
            dadosNovos: {
              nomeFantasia: "Novo",
              valorContratual: "DADO_FINANCEIRO_RESTRITO",
            },
            camposAlterados: ["nomeFantasia", "valorContratual"],
            requestId: "request-1",
            versaoEntidade: 2,
            createdAt: "2026-08-26T12:00:00.000Z",
            usuario: {
              id: crypto.randomUUID(),
              nome: "Maria Gestora",
              email: "maria@example.test",
            },
          },
        ]}
      />,
    );

    await browserUser.click(
      screen.getByRole("button", { name: "Ver detalhes" }),
    );
    const dialog = screen.getByRole("dialog", {
      name: "Detalhes do evento",
    });
    expect(dialog).toBeInTheDocument();
    expect(
      within(dialog).getByRole("columnheader", { name: "Antes" }),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByRole("columnheader", { name: "Depois" }),
    ).toBeInTheDocument();
    expect(within(dialog).getByText("Antigo")).toBeInTheDocument();
    expect(within(dialog).getByText("Novo")).toBeInTheDocument();
    expect(within(dialog).getAllByText("Protegido")).toHaveLength(2);
    expect(within(dialog).queryByText("125000.50")).not.toBeInTheDocument();

    await browserUser.click(
      within(dialog).getByRole("button", { name: "Fechar" }),
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
