import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("../configuracoes.actions", () => ({
  updateConfiguracaoAction: vi.fn(),
}));

import {
  ConfiguracoesPageContent,
  type ConfiguracoesPageData,
} from "./configuracoes-page-content";

function renderPage(data: ConfiguracoesPageData) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <ConfiguracoesPageContent {...data} />
    </QueryClientProvider>,
  );
}

describe("ConfiguracoesPageContent", () => {
  it("explica quando nenhum módulo publicou configurações", () => {
    renderPage({ items: [] });

    expect(
      screen.getByRole("heading", { name: "Nenhuma configuração disponível" }),
    ).toBeVisible();
  });

  it("apresenta metadados, default e bloqueia edição sem permissão", () => {
    renderPage({
      items: [
        {
          chave: "admin.teste.limite",
          nome: "Limite de teste",
          descricao: "Quantidade máxima permitida.",
          tipo: "INTEGER",
          valorAtual: 4,
          valorPadrao: 3,
          validacao: { minimo: 1, maximo: 5 },
          modulo: "ADMIN",
          permissao: "admin.configuracoes.editar",
          aplicacao: "IMEDIATA",
          sobrescrita: true,
          versao: 2,
          editavel: false,
        },
      ],
    });

    expect(
      screen.getByRole("heading", { name: "Limite de teste" }),
    ).toBeVisible();
    expect(screen.getByLabelText("Limite de teste")).toHaveValue(4);
    expect(screen.getByRole("button", { name: "Salvar" })).toBeDisabled();
    expect(screen.getByText("Padrão: 3")).toBeVisible();
    expect(
      screen.getByText(
        "Você não possui permissão para alterar este parâmetro.",
      ),
    ).toBeVisible();
  });
});
