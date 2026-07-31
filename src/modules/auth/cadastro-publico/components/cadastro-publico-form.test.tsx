import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CadastroPublicoForm } from "./cadastro-publico-form";

const push = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
}));

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
});

describe("CadastroPublicoForm", () => {
  it("começa pela consulta de CPF e aplica a máscara visual", async () => {
    const user = userEvent.setup();
    render(
      <CadastroPublicoForm consultarAction={vi.fn()} criarAction={vi.fn()} />,
    );

    const cpf = screen.getByLabelText("CPF");
    expect(cpf).toBeVisible();
    expect(
      screen.queryByLabelText("E-mail corporativo"),
    ).not.toBeInTheDocument();

    await user.type(cpf, "12345678901");
    expect(cpf).toHaveValue("123.456.789-01");

    await user.clear(cpf);
    await user.click(screen.getByRole("button", { name: "Continuar" }));

    expect(cpf).toHaveFocus();
    expect(
      screen.getByText("Informe um CPF válido com 11 dígitos."),
    ).toBeVisible();
  });

  it("mantém falha pública na identificação", async () => {
    const user = userEvent.setup();
    render(
      <CadastroPublicoForm
        consultarAction={vi.fn().mockResolvedValue({
          status: "ERRO",
          mensagem:
            "Não foi possível continuar o cadastro. Confira os dados ou procure o setor responsável.",
        })}
        criarAction={vi.fn()}
      />,
    );

    await user.type(screen.getByLabelText("CPF"), "12345678901");
    await user.click(screen.getByRole("button", { name: "Continuar" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Não foi possível continuar o cadastro",
    );
    expect(
      screen.queryByLabelText("E-mail corporativo"),
    ).not.toBeInTheDocument();
  });

  it("avança para credenciais e mostra somente o nome mascarado", async () => {
    const user = userEvent.setup();
    render(
      <CadastroPublicoForm
        consultarAction={vi.fn().mockResolvedValue({
          status: "ELEGIVEL",
          nomeMascarado: "Danilo S. B.",
          vinculoTemporario: "token-opaco",
        })}
        criarAction={vi.fn()}
      />,
    );

    await user.type(screen.getByLabelText("CPF"), "12345678901");
    await user.click(screen.getByRole("button", { name: "Continuar" }));

    expect(await screen.findByText("Danilo S. B.")).toBeVisible();
    expect(screen.getByLabelText("E-mail corporativo")).toBeVisible();
    expect(screen.queryByLabelText("CPF")).not.toBeInTheDocument();
  });

  it("exige senha, confirmação e igualdade entre os campos", async () => {
    const user = userEvent.setup();
    render(
      <CadastroPublicoForm
        consultarAction={vi.fn().mockResolvedValue({
          status: "ELEGIVEL",
          nomeMascarado: "Danilo S. B.",
          vinculoTemporario: "token-opaco",
        })}
        criarAction={vi.fn()}
      />,
    );

    await user.type(screen.getByLabelText("CPF"), "12345678901");
    await user.click(screen.getByRole("button", { name: "Continuar" }));
    await user.type(
      await screen.findByLabelText("E-mail corporativo"),
      "danilo@cifraengenharia.com.br",
    );
    await user.type(screen.getByLabelText("Senha"), "senha-secreta");
    await user.click(screen.getByRole("button", { name: "Criar cadastro" }));

    expect(await screen.findByText("Confirme a senha.")).toBeVisible();
    expect(screen.getByLabelText("Confirmar senha")).toHaveFocus();

    await user.type(screen.getByLabelText("Confirmar senha"), "outra-senha");
    await user.click(screen.getByRole("button", { name: "Criar cadastro" }));

    expect(
      await screen.findByText("As senhas devem ser iguais."),
    ).toBeVisible();
  });

  it("desabilita o botão e informa o carregamento", async () => {
    const user = userEvent.setup();
    let release:
      | ((value: {
          status: "ELEGIVEL";
          nomeMascarado: string;
          vinculoTemporario: string;
        }) => void)
      | undefined;
    const consultarAction = vi.fn(
      () =>
        new Promise<{
          status: "ELEGIVEL";
          nomeMascarado: string;
          vinculoTemporario: string;
        }>((resolve) => {
          release = resolve;
        }),
    );
    render(
      <CadastroPublicoForm
        consultarAction={consultarAction}
        criarAction={vi.fn()}
      />,
    );

    await user.type(screen.getByLabelText("CPF"), "12345678901");
    await user.click(screen.getByRole("button", { name: "Continuar" }));

    expect(
      screen.getByRole("button", { name: "Consultando..." }),
    ).toBeDisabled();

    release?.({
      status: "ELEGIVEL",
      nomeMascarado: "Danilo S. B.",
      vinculoTemporario: "token-opaco",
    });
    await screen.findByLabelText("E-mail corporativo");
  });

  it("permite voltar e informar outro CPF", async () => {
    const user = userEvent.setup();
    render(
      <CadastroPublicoForm
        consultarAction={vi.fn().mockResolvedValue({
          status: "ELEGIVEL",
          nomeMascarado: "Danilo S. B.",
          vinculoTemporario: "token-opaco",
        })}
        criarAction={vi.fn()}
      />,
    );

    await user.type(screen.getByLabelText("CPF"), "12345678901");
    await user.click(screen.getByRole("button", { name: "Continuar" }));
    await user.click(
      await screen.findByRole("button", {
        name: "Informar outro CPF",
      }),
    );

    expect(screen.getByLabelText("CPF")).toBeVisible();
    expect(
      screen.queryByLabelText("E-mail corporativo"),
    ).not.toBeInTheDocument();
  });

  it("limpa senhas após falha e direciona após sucesso", async () => {
    const user = userEvent.setup();
    const criarAction = vi
      .fn()
      .mockResolvedValueOnce({
        status: "ERRO",
        mensagem:
          "Não foi possível continuar o cadastro. Confira os dados ou procure o setor responsável.",
      })
      .mockResolvedValueOnce({ status: "SUCESSO" });
    render(
      <CadastroPublicoForm
        consultarAction={vi.fn().mockResolvedValue({
          status: "ELEGIVEL",
          nomeMascarado: "Danilo S. B.",
          vinculoTemporario: "token-opaco",
        })}
        criarAction={criarAction}
      />,
    );

    await user.type(screen.getByLabelText("CPF"), "12345678901");
    await user.click(screen.getByRole("button", { name: "Continuar" }));
    await user.type(
      await screen.findByLabelText("E-mail corporativo"),
      "danilo@cifraengenharia.com.br",
    );
    await user.type(screen.getByLabelText("Senha"), "senha-secreta");
    await user.type(screen.getByLabelText("Confirmar senha"), "senha-secreta");
    await user.click(screen.getByRole("button", { name: "Criar cadastro" }));

    await waitFor(() => {
      expect(screen.getByLabelText("Senha")).toHaveValue("");
      expect(screen.getByLabelText("Confirmar senha")).toHaveValue("");
    });

    await user.type(screen.getByLabelText("Senha"), "senha-secreta");
    await user.type(screen.getByLabelText("Confirmar senha"), "senha-secreta");
    await user.click(screen.getByRole("button", { name: "Criar cadastro" }));

    await waitFor(() => {
      expect(push).toHaveBeenCalledWith("/cadastro/verifique-seu-email");
    });
  });
});
