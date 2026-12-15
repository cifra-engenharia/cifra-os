import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CadastroPublicoForm } from "./cadastro-publico-form";

const push = vi.fn();
const email = "pessoa@cifraengenharia.com.br";
const senha = "senha-de-teste";

async function selecionarLotacao(user: ReturnType<typeof userEvent.setup>) {
  screen.getByRole("combobox", { name: "Estado de lotação" }).focus();
  await user.keyboard("{ArrowDown}");
  await user.click(screen.getByRole("option", { name: "Piauí" }));
}

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
}));

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe("CadastroPublicoForm", () => {
  it("exige o preenchimento do nome completo", async () => {
    const criarAction = vi.fn();
    const user = userEvent.setup();
    render(<CadastroPublicoForm criarAction={criarAction} />);

    const nomeField = screen.getByLabelText("Nome completo");
    await user.click(screen.getByRole("button", { name: "Criar cadastro" }));
    expect(criarAction).not.toHaveBeenCalled();
    expect(nomeField).toHaveFocus();
    expect(nomeField).toHaveAccessibleDescription("Informe seu nome.");
  });

  it("abre com o seletor de lotação e valida o domínio", async () => {
    const criarAction = vi.fn();
    const user = userEvent.setup();
    render(<CadastroPublicoForm criarAction={criarAction} />);

    expect(screen.queryByLabelText("CPF")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Senha")).toHaveAttribute(
      "autocomplete",
      "new-password",
    );
    expect(screen.getByLabelText("Confirmar senha")).toBeVisible();
    expect(screen.getByRole("combobox", { name: "Estado de lotação" })).toBeVisible();
    expect(
      screen.getByRole("link", { name: "Voltar ao login" }),
    ).toHaveAttribute("href", "/login");

    await user.type(screen.getByLabelText("Nome completo"), "Maria Silva");
    const emailField = screen.getByLabelText("E-mail corporativo");
    await user.type(emailField, "pessoa@example.com");
    await user.click(screen.getByRole("button", { name: "Criar cadastro" }));

    expect(criarAction).not.toHaveBeenCalled();
    expect(emailField).toHaveFocus();
    expect(emailField).toHaveAccessibleDescription(
      "Informe seu e-mail @cifraengenharia.com.br.",
    );
  });

  it("exige senhas iguais e direciona depois da resposta", async () => {
    const criarAction = vi.fn().mockResolvedValue({ status: "SUCESSO" });
    const user = userEvent.setup();
    render(<CadastroPublicoForm criarAction={criarAction} />);

    await user.type(screen.getByLabelText("Nome completo"), "Maria Silva");
    await user.type(screen.getByLabelText("E-mail corporativo"), email);
    await user.type(screen.getByLabelText("Senha"), senha);
    const confirmation = screen.getByLabelText("Confirmar senha");
    await user.type(confirmation, "outra-senha");
    const submit = screen.getByRole("button", { name: "Criar cadastro" });
    await user.click(submit);

    expect(criarAction).not.toHaveBeenCalled();
    expect(confirmation).toHaveFocus();
    expect(confirmation).toHaveAccessibleDescription(
      "As senhas devem ser iguais.",
    );

    await user.clear(confirmation);
    await user.type(confirmation, senha);
    await user.click(submit);
    expect(screen.getByRole("combobox", { name: "Estado de lotação" })).toHaveFocus();
    await selecionarLotacao(user);
    await user.click(submit);

    expect(criarAction).toHaveBeenCalledExactlyOnceWith({
      nome: "Maria Silva",
      email,
      senha,
      confirmarSenha: senha,
      ufLotacao: "PI",
    });
    await waitFor(() =>
      expect(push).toHaveBeenCalledWith("/cadastro/verifique-seu-email"),
    );
  });

  it("bloqueia envio simultâneo e limpa senhas após falha", async () => {
    const result = Promise.withResolvers<{
      status: "ERRO";
      mensagem: string;
    }>();
    const user = userEvent.setup();
    render(<CadastroPublicoForm criarAction={() => result.promise} />);

    await user.type(screen.getByLabelText("Nome completo"), "Maria Silva");
    await user.type(screen.getByLabelText("E-mail corporativo"), email);
    await user.type(screen.getByLabelText("Senha"), senha);
    await user.type(screen.getByLabelText("Confirmar senha"), senha);
    await selecionarLotacao(user);
    await user.click(screen.getByRole("button", { name: "Criar cadastro" }));
    expect(
      screen.getByRole("button", { name: "Criando cadastro..." }),
    ).toBeDisabled();

    result.resolve({
      status: "ERRO",
      mensagem: "Não foi possível continuar o cadastro.",
    });
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Não foi possível continuar o cadastro.",
    );
    expect(screen.getByLabelText("Senha")).toHaveValue("");
    expect(screen.getByLabelText("Confirmar senha")).toHaveValue("");
    expect(screen.getByLabelText("E-mail corporativo")).toHaveValue(email);
  });
});
