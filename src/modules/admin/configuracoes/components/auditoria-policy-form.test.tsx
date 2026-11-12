import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { CONFIGURACOES_CATALOGO } from "../configuracoes.catalog";
import { isAuditoriaPolicyKey } from "../auditoria-policy";
import { ConfiguracoesPageContent } from "./configuracoes-page-content";
import type { ConfiguracaoPageItem } from "./configuracoes-page-content";
import { updateAuditoriaPolicyAction } from "../auditoria-policy.actions";
vi.mock("../auditoria-policy.actions", () => ({
  updateAuditoriaPolicyAction: vi.fn(),
}));
vi.mock("../configuracoes.actions", () => ({
  updateConfiguracaoAction: vi.fn(),
}));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
function setup(editavel = true) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ConfiguracoesPageContent
        items={CONFIGURACOES_CATALOGO.list()
          .filter((item) => isAuditoriaPolicyKey(item.chave))
          .map((item) => ({
            ...item,
            valorAtual: item.valorPadrao,
            versao: null,
            sobrescrita: false,
            editavel,
          }))}
      />
    </QueryClientProvider>,
  );
  return userEvent.setup();
}
it("mostra padrão indefinido e impede edição sem permissão", () => {
  setup(false);
  expect(screen.getByRole("heading", { name: "Auditoria" })).toBeVisible();
  expect(
    screen.getByRole("combobox", { name: "Prazo de retenção" }),
  ).toBeDisabled();
  expect(
    screen.getByRole("button", { name: "Salvar política" }),
  ).toBeDisabled();
  expect(
    screen.getByRole("combobox", { name: "Prazo de retenção" }),
  ).toHaveTextContent("Indefinido");
});
it.each([true, false])(
  "atualiza prazo e versões após refetch, editável %s",
  async (editavel) => {
    const client = new QueryClient();
    const items: ConfiguracaoPageItem[] = CONFIGURACOES_CATALOGO.list()
      .filter((item) => isAuditoriaPolicyKey(item.chave))
      .map((item) => ({
        ...item,
        valorAtual: item.valorPadrao,
        versao: null,
        sobrescrita: false,
        editavel,
      }));
    const view = (data: ConfiguracaoPageItem[]) => (
      <QueryClientProvider client={client}>
        <ConfiguracoesPageContent items={data} />
      </QueryClientProvider>
    );
    const { rerender } = render(view(items));
    rerender(
      view(
        items.map((item) => ({
          ...item,
          versao: 3,
          sobrescrita: true,
          valorAtual: item.tipo === "INTEGER" ? 24 : "RETROATIVO",
        })),
      ),
    );
    expect(
      screen.getByRole("combobox", { name: "Prazo de retenção" }),
    ).toHaveTextContent("2 anos");
    expect(
      screen.getByRole("combobox", { name: "Alcance desta alteração" }),
    ).toHaveTextContent("Novos registros");
    if (editavel) {
      vi.mocked(updateAuditoriaPolicyAction).mockResolvedValue({
        status: "ERRO",
        mensagem: "teste",
        correlationId: "teste",
      });
      await userEvent
        .setup()
        .click(screen.getByRole("button", { name: "Salvar política" }));
      expect(updateAuditoriaPolicyAction).toHaveBeenCalledWith(
        expect.objectContaining({
          prazo: "2_ANOS",
          versaoPrazo: 3,
          versaoAlcance: 3,
        }),
      );
    }
  },
);
it("exibe meses só para personalizado e envia prazo e versões juntos", async () => {
  const user = setup();
  expect(screen.queryByRole("spinbutton")).not.toBeInTheDocument();
  await user.click(screen.getByRole("combobox", { name: "Prazo de retenção" }));
  await user.click(screen.getByRole("option", { name: "Personalizado" }));
  await user.type(
    screen.getByRole("spinbutton", { name: "Período em meses" }),
    "7",
  );
  vi.mocked(updateAuditoriaPolicyAction).mockResolvedValue({
    status: "SUCESSO",
    mensagem:
      "Política salva. A retenção será calculada na leitura dos registros administrativos.",
    policy: {
      meses: 7,
      alcance: "NOVOS_REGISTROS",
      versaoPrazo: 1,
      versaoAlcance: 1,
    },
  });
  await user.click(screen.getByRole("button", { name: "Salvar política" }));
  await waitFor(() =>
    expect(updateAuditoriaPolicyAction).toHaveBeenCalledWith(
      expect.objectContaining({
        prazo: "PERSONALIZADO",
        meses: 7,
        alcance: "NOVOS_REGISTROS",
        versaoPrazo: null,
        versaoAlcance: null,
      }),
    ),
  );
  expect(await screen.findByRole("status")).toHaveTextContent("Política salva");
});
it("exige confirmação retroativa e a limpa ao mudar o prazo", async () => {
  const user = setup();
  await user.click(
    screen.getByRole("combobox", { name: "Alcance desta alteração" }),
  );
  await user.click(screen.getByRole("option", { name: "Retroativo" }));
  const confirmation = screen.getByRole("checkbox");
  expect(confirmation).not.toBeChecked();
  await user.click(screen.getByRole("button", { name: "Salvar política" }));
  expect(updateAuditoriaPolicyAction).not.toHaveBeenCalled();
  await user.click(confirmation);
  expect(confirmation).toBeChecked();
  await user.click(screen.getByRole("combobox", { name: "Prazo de retenção" }));
  await user.click(screen.getByRole("option", { name: "2 anos" }));
  expect(confirmation).not.toBeChecked();
});
