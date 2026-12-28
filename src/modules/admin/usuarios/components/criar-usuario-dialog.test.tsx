import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { QueryProvider } from "@/core/query/query-provider";

import { CriarUsuarioDialog } from "./criar-usuario-dialog";

const funcionario = { id: crypto.randomUUID(), nome: "Maria da Silva", disponivel: true };
const perfil = { id: crypto.randomUUID(), nome: "Operador" };
const references = { funcionarios: [funcionario], perfis: [perfil] };

beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function setup() {
  const fetch = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({
      temporaryPassword: "temporaria-segura",
      expiresAt: new Date().toISOString(),
    }),
  });
  vi.stubGlobal("fetch", fetch);
  render(
    <QueryProvider>
      <CriarUsuarioDialog references={references} />
    </QueryProvider>,
  );
  return { user: userEvent.setup(), fetch };
}

describe("CriarUsuarioDialog", () => {
  it("abre o formulário existente ao chegar pelo atalho do dashboard", () => {
    render(
      <QueryProvider>
        <CriarUsuarioDialog references={references} initialOpen />
      </QueryProvider>,
    );
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });
  it("usa as ações secundária e primária do formulário com foco visível", async () => {
    const { user } = setup();
    await user.click(screen.getByRole("button", { name: "Criar usuário" }));

    const dialog = screen.getByRole("dialog");
    const cancel = screen.getByRole("button", { name: "Cancelar" });
    const submit = dialog.querySelector('button[type="submit"]');

    expect(cancel).toHaveAttribute("type", "button");
    expect(cancel).toHaveClass(
      "min-h-11",
      "border-border-strong",
      "focus-visible:ring-4",
    );
    expect(cancel.parentElement).toHaveClass(
      "flex-wrap",
      "justify-end",
      "border-t",
    );
    expect(submit).toHaveClass(
      "min-h-11",
      "bg-accent",
      "focus-visible:ring-4",
      "disabled:opacity-50",
    );

    await user.click(cancel);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("desabilita as duas ações enquanto a criação está pendente", async () => {
    const { user, fetch } = setup();
    let release!: () => void;
    fetch.mockImplementation(
      () =>
        new Promise((resolve) => {
          release = () =>
            resolve({
              ok: true,
              json: async () => ({
                temporaryPassword: "temporaria-segura",
                expiresAt: new Date().toISOString(),
              }),
            });
        }),
    );

    await user.click(screen.getByRole("button", { name: "Criar usuário" }));
    await user.click(screen.getByRole("combobox", { name: "Funcionário" }));
    await user.click(screen.getByRole("option", { name: funcionario.nome }));
    await user.type(
      screen.getByRole("textbox", { name: "E-mail corporativo" }),
      "pessoa@cifraengenharia.com.br",
    );
    await user.click(
      screen.getByRole("dialog").querySelector('button[type="submit"]')!,
    );

    await waitFor(() => expect(fetch).toHaveBeenCalledOnce());
    expect(screen.getByRole("button", { name: "Cancelar" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Criando..." })).toBeDisabled();
    release();
    await waitFor(() =>
      expect(screen.getByLabelText("Senha temporária")).toBeInTheDocument(),
    );
  });

  it("usa a ação primária do cabeçalho e abre o diálogo por teclado", async () => {
    const { user } = setup();
    const trigger = screen.getByRole("button", { name: "Criar usuário" });
    expect(trigger).toHaveAttribute("type", "button");
    expect(trigger).toHaveClass("h-11", "bg-accent", "focus-visible:ring-4");
    await user.tab();
    expect(trigger).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("exige funcionário antes de enviar o formulário", async () => {
    const { user, fetch } = setup();
    await user.click(screen.getByRole("button", { name: "Criar usuário" }));
    await user.type(
      screen.getByRole("textbox", { name: "E-mail corporativo" }),
      "pessoa@cifraengenharia.com.br",
    );
    await user.click(screen.getByRole("button", { name: "Criar usuário" }));
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each([false, true])(
    "usa Select e envia perfil opcional (com perfil: %s)",
    async (withProfile) => {
      const { user, fetch } = setup();
      await user.click(screen.getByRole("button", { name: "Criar usuário" }));

      const employeeSelect = screen.getByRole("combobox", {
        name: "Funcionário",
      });
      const profileSelect = screen.getByRole("combobox", {
        name: "Perfil inicial opcional",
      });
      expect(employeeSelect).toHaveAttribute("data-slot", "select-trigger");
      expect(employeeSelect).toHaveAttribute("aria-required", "true");
      expect(employeeSelect).toHaveTextContent("Selecione um funcionário");
      expect(profileSelect).toHaveAttribute("data-slot", "select-trigger");
      expect(profileSelect).toHaveTextContent("Sem perfil");

      await user.click(employeeSelect);
      await user.click(screen.getByRole("option", { name: funcionario.nome }));
      if (withProfile) {
        await user.click(profileSelect);
        await user.click(screen.getByRole("option", { name: perfil.nome }));
      }
      await user.type(
        screen.getByRole("textbox", { name: "E-mail corporativo" }),
        "pessoa@cifraengenharia.com.br",
      );
      await user.click(screen.getByRole("button", { name: "Criar usuário" }));

      await waitFor(() => expect(fetch).toHaveBeenCalledOnce());
      expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({
        funcionarioId: funcionario.id,
        email: "pessoa@cifraengenharia.com.br",
        perfilId: withProfile ? perfil.id : null,
      });
      expect(screen.getByLabelText("Senha temporária")).toHaveTextContent(
        "temporaria-segura",
      );
      await user.click(screen.getByRole("button", { name: "Fechar" }));
      await user.click(screen.getByRole("button", { name: "Criar usuário" }));
      expect(screen.queryByText("temporaria-segura")).not.toBeInTheDocument();
    },
  );

  it("permite voltar a Sem perfil após escolher um perfil", async () => {
    const { user, fetch } = setup();
    await user.click(screen.getByRole("button", { name: "Criar usuário" }));
    await user.click(screen.getByRole("combobox", { name: "Funcionário" }));
    await user.click(screen.getByRole("option", { name: funcionario.nome }));
    const profileSelect = screen.getByRole("combobox", {
      name: "Perfil inicial opcional",
    });
    await user.click(profileSelect);
    await user.click(screen.getByRole("option", { name: perfil.nome }));
    await user.click(profileSelect);
    await user.click(screen.getByRole("option", { name: "Sem perfil" }));
    await user.type(
      screen.getByRole("textbox", { name: "E-mail corporativo" }),
      "pessoa@cifraengenharia.com.br",
    );
    await user.click(screen.getByRole("button", { name: "Criar usuário" }));
    await waitFor(() => expect(fetch).toHaveBeenCalledOnce());
    expect(JSON.parse(fetch.mock.calls[0][1].body).perfilId).toBeNull();
  });

  it("exibe o identificador retornado no erro de criação", async () => {
    const { user, fetch } = setup();
    const correlationId = "cad086b0-86be-48a7-8987-60221da85c7e";
    fetch.mockResolvedValueOnce({
      ok: false,
      json: async () => ({
        mensagem: "Funcionário não encontrado.",
        correlationId,
      }),
    });
    await user.click(screen.getByRole("button", { name: "Criar usuário" }));
    await user.click(screen.getByRole("combobox", { name: "Funcionário" }));
    await user.click(screen.getByRole("option", { name: funcionario.nome }));
    await user.type(
      screen.getByRole("textbox", { name: "E-mail corporativo" }),
      "pessoa@cifraengenharia.com.br",
    );
    await user.click(
      screen.getByRole("dialog").querySelector('button[type="submit"]')!,
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(correlationId);
  });
});
