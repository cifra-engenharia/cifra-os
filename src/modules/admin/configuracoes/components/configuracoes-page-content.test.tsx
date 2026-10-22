import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../configuracoes.actions", () => ({
  updateConfiguracaoAction: vi.fn(),
}));

import { updateConfiguracaoAction } from "../configuracoes.actions";
import {
  CONFIGURACOES_CATALOGO,
  NOTIFICACOES_RH_EMAILS,
} from "../configuracoes.catalog";

import {
  ConfiguracoesPageContent,
  type ConfiguracoesPageData,
} from "./configuracoes-page-content";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function renderPage(data: ConfiguracoesPageData) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <ConfiguracoesPageContent {...data} />
    </QueryClientProvider>,
  );
}

describe("ConfiguracoesPageContent", () => {
  it.each([true, false])(
    "mostra matriz obrigatória e lista multilinha com edição %s",
    (editavel) => {
      renderPage({
        items: [
          {
            ...CONFIGURACOES_CATALOGO.require(NOTIFICACOES_RH_EMAILS),
            valorAtual: "",
            sobrescrita: false,
            versao: null,
            editavel,
          },
        ],
      });
      expect(
        screen.getByRole("table", { name: "Eventos obrigatórios" }),
      ).toBeVisible();
      expect(
        screen.getByText("Recuperação do acesso do Admin realizada"),
      ).toBeVisible();
      expect(
        screen.getByText("Vínculo encerrado com usuário ativo"),
      ).toBeVisible();
      const field = screen.getByRole("textbox", {
        name: "E-mails para alertas de vínculo encerrado",
      });
      expect(field.tagName).toBe("TEXTAREA");
      if (!editavel) expect(field).toBeDisabled();
      expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    },
  );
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
    expect(
      screen.getByRole("button", { name: "Salvar alterações" }),
    ).toBeDisabled();
    expect(screen.getByText("Padrão: 3")).toBeVisible();
    expect(
      screen.getByText(
        "Você não possui permissão para alterar este parâmetro.",
      ),
    ).toBeVisible();
  });

  it("organiza as políticas em navegação interna e abre sessão por padrão", () => {
    renderPage({
      items: [
        integerItem({
          chave: "admin.seguranca.senha_temporaria.validade_minutos",
          nome: "Validade da senha temporária",
          valorAtual: 30,
          valorPadrao: 30,
          validacao: { minimo: 5, maximo: 120 },
          aplicacao: "PROXIMA_OPERACAO",
        }),
        integerItem({
          chave: "admin.seguranca.sessao.timeout_inatividade_minutos",
          nome: "Timeout por inatividade",
          valorAtual: 240,
          valorPadrao: 240,
          validacao: { minimo: 30, maximo: 480 },
          aplicacao: "NOVA_SESSAO",
        }),
      ],
    });

    expect(
      screen.getByRole("button", { name: /sessão.*timeout e duração/i }),
    ).toHaveAttribute("aria-current", "page");
    expect(
      screen.getByRole("heading", { name: "Timeout por inatividade" }),
    ).toBeVisible();
    expect(
      screen.queryByRole("heading", { name: "Validade da senha temporária" }),
    ).not.toBeInTheDocument();
  });

  it("sincroniza o slider com o campo numérico e preserva os limites oficiais", async () => {
    const user = userEvent.setup();
    renderPage({
      items: [
        integerItem({
          chave: "admin.seguranca.sessao.timeout_inatividade_minutos",
          nome: "Timeout por inatividade",
          valorAtual: 240,
          valorPadrao: 240,
          validacao: { minimo: 30, maximo: 480 },
          aplicacao: "NOVA_SESSAO",
        }),
      ],
    });

    const slider = screen.getByRole("slider", {
      name: "Ajustar Timeout por inatividade",
    });
    expect(slider).toHaveAttribute("min", "30");
    expect(slider).toHaveAttribute("max", "480");

    const input = screen.getByRole("spinbutton", {
      name: "Timeout por inatividade",
    });
    await user.clear(input);
    await user.type(input, "300");

    expect(slider).toHaveValue("300");
  });

  it("exige confirmação explícita somente depois de uma alteração crítica", async () => {
    const user = userEvent.setup();
    renderPage({
      items: [
        {
          chave: "admin.seguranca.senha.tamanho_minimo",
          nome: "Tamanho mínimo da senha",
          descricao: "Quantidade mínima de caracteres.",
          tipo: "INTEGER",
          valorAtual: 8,
          valorPadrao: 8,
          validacao: { minimo: 8, maximo: 32 },
          modulo: "ADMIN",
          permissao: "admin.configuracoes.seguranca",
          aplicacao: "PROXIMA_ALTERACAO_SENHA",
          alteracaoCritica: {
            confirmacao: "SIMPLES",
            criticidadeAuditoria: "ALTA",
          },
          sobrescrita: false,
          versao: null,
          editavel: true,
        },
      ],
    });

    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();

    const input = screen.getByRole("spinbutton", {
      name: "Tamanho mínimo da senha",
    });
    await user.clear(input);
    await user.type(input, "10");

    expect(
      screen.getByRole("checkbox", {
        name: /confirmo esta alteração crítica/i,
      }),
    ).toBeRequired();
    expect(
      screen.getByRole("button", { name: "Salvar alterações" }),
    ).toBeDisabled();
  });

  it("usa o Select do shadcn para opções enumeradas", () => {
    renderPage({
      items: [
        {
          chave: "admin.seguranca.senha.complexidade",
          nome: "Complexidade da senha",
          descricao: "Conjuntos de caracteres exigidos em novas senhas.",
          tipo: "ENUM",
          valorAtual: "SOMENTE_COMPRIMENTO",
          valorPadrao: "SOMENTE_COMPRIMENTO",
          validacao: {
            opcoes: [
              {
                valor: "SOMENTE_COMPRIMENTO",
                rotulo: "Somente comprimento",
              },
              { valor: "LETRAS_E_NUMEROS", rotulo: "Letras e números" },
            ],
          },
          modulo: "ADMIN",
          permissao: "admin.configuracoes.seguranca",
          aplicacao: "PROXIMA_ALTERACAO_SENHA",
          alteracaoCritica: {
            confirmacao: "SIMPLES",
            criticidadeAuditoria: "ALTA",
          },
          sobrescrita: false,
          versao: null,
          editavel: true,
        },
      ],
    });

    expect(
      screen.getByRole("combobox", { name: "Complexidade da senha" }),
    ).toHaveAttribute("data-slot", "select-trigger");
  });

  it("envia somente as políticas alteradas pela ação compartilhada da categoria", async () => {
    const user = userEvent.setup();
    vi.mocked(updateConfiguracaoAction).mockResolvedValue({
      status: "SUCESSO",
      mensagem: "Configuração atualizada com sucesso.",
    });
    renderPage({
      items: [
        integerItem({
          chave: "admin.seguranca.sessao.timeout_inatividade_minutos",
          nome: "Timeout por inatividade",
          valorAtual: 240,
          valorPadrao: 240,
          validacao: { minimo: 30, maximo: 480 },
          aplicacao: "NOVA_SESSAO",
        }),
      ],
    });

    const input = screen.getByRole("spinbutton", {
      name: "Timeout por inatividade",
    });
    await user.clear(input);
    await user.type(input, "300");
    await user.click(
      screen.getByRole("checkbox", {
        name: /confirmo esta alteração crítica/i,
      }),
    );
    await user.click(screen.getByRole("button", { name: "Salvar alterações" }));

    await waitFor(() =>
      expect(updateConfiguracaoAction).toHaveBeenCalledOnce(),
    );
    const formData = vi.mocked(updateConfiguracaoAction).mock.calls[0][1];
    expect(formData.get("chave")).toBe(
      "admin.seguranca.sessao.timeout_inatividade_minutos",
    );
    expect(formData.get("valor")).toBe("300");
    expect(formData.get("confirmacao")).toBe("on");
  });

  it("mostra o código de rastreamento quando a atualização falha", async () => {
    const user = userEvent.setup();
    const correlationId = "cad086b0-86be-48a7-8987-60221da85c7e";
    vi.mocked(updateConfiguracaoAction).mockResolvedValue({
      status: "ERRO",
      mensagem: "Não foi possível concluir a operação.",
      correlationId,
    });
    renderPage({
      items: [
        integerItem({
          chave: "admin.seguranca.sessao.timeout_inatividade_minutos",
          nome: "Timeout por inatividade",
          valorAtual: 240,
          valorPadrao: 240,
          validacao: { minimo: 30, maximo: 480 },
          aplicacao: "NOVA_SESSAO",
        }),
      ],
    });
    const input = screen.getByRole("spinbutton", {
      name: "Timeout por inatividade",
    });
    await user.clear(input);
    await user.type(input, "300");
    await user.click(
      screen.getByRole("checkbox", {
        name: /confirmo esta alteração crítica/i,
      }),
    );
    await user.click(screen.getByRole("button", { name: "Salvar alterações" }));
    expect(await screen.findByRole("status")).toHaveTextContent(correlationId);
  });

  it("ordena alterações conjuntas de sessão para preservar o invariante durante o envio", async () => {
    const user = userEvent.setup();
    vi.mocked(updateConfiguracaoAction).mockResolvedValue({
      status: "SUCESSO",
      mensagem: "Configuração atualizada com sucesso.",
    });
    renderPage({
      items: [
        integerItem({
          chave: "admin.seguranca.sessao.timeout_inatividade_minutos",
          nome: "Timeout por inatividade",
          valorAtual: 60,
          valorPadrao: 240,
          validacao: { minimo: 30, maximo: 480 },
          aplicacao: "NOVA_SESSAO",
        }),
        integerItem({
          chave: "admin.seguranca.sessao.duracao_maxima_horas",
          nome: "Duração máxima da sessão",
          valorAtual: 1,
          valorPadrao: 8,
          validacao: { minimo: 1, maximo: 24 },
          aplicacao: "NOVA_SESSAO",
        }),
      ],
    });

    const timeout = screen.getByRole("spinbutton", {
      name: "Timeout por inatividade",
    });
    await user.clear(timeout);
    await user.type(timeout, "480");

    const duration = screen.getByRole("spinbutton", {
      name: "Duração máxima da sessão",
    });
    await user.clear(duration);
    await user.type(duration, "8");

    await user.click(
      screen.getByRole("checkbox", {
        name: /confirmo esta alteração crítica/i,
      }),
    );
    await user.click(screen.getByRole("button", { name: "Salvar alterações" }));

    await waitFor(() =>
      expect(updateConfiguracaoAction).toHaveBeenCalledTimes(2),
    );
    expect(
      vi.mocked(updateConfiguracaoAction).mock.calls[0][1].get("chave"),
    ).toBe("admin.seguranca.sessao.duracao_maxima_horas");
    expect(
      vi.mocked(updateConfiguracaoAction).mock.calls[1][1].get("chave"),
    ).toBe("admin.seguranca.sessao.timeout_inatividade_minutos");
  });
});

function integerItem(
  overrides: Partial<ConfiguracoesPageData["items"][number]> &
    Pick<ConfiguracoesPageData["items"][number], "chave" | "nome">,
): ConfiguracoesPageData["items"][number] {
  const { chave, nome, ...rest } = overrides;
  return {
    chave,
    nome,
    descricao: "Descrição da política.",
    tipo: "INTEGER",
    valorAtual: 1,
    valorPadrao: 1,
    validacao: { minimo: 1, maximo: 10 },
    modulo: "ADMIN",
    permissao: "admin.configuracoes.seguranca",
    aplicacao: "IMEDIATA",
    alteracaoCritica: {
      confirmacao: "SIMPLES",
      criticidadeAuditoria: "ALTA",
    },
    sobrescrita: false,
    versao: null,
    editavel: true,
    ...rest,
  } as ConfiguracoesPageData["items"][number];
}
