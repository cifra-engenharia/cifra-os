import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { LoginForm } from "./login-form";

afterEach(() => {
  cleanup();
});

describe("LoginForm", () => {
  it("não envia credenciais pela URL mesmo antes de o JavaScript carregar", () => {
    render(<LoginForm loginAction={vi.fn()} />);
    const form = screen.getByLabelText("Senha").closest("form");
    expect(form?.method).toBe("post");
    expect(new FormData(form!).has("senha")).toBe(false);
    expect(new FormData(form!).has("email")).toBe(false);
  });

  it("exibe campos, cadastro e mensagem pública genérica", async () => {
    const user = userEvent.setup();
    const loginAction = vi.fn().mockResolvedValue({
      status: "ERRO",
      mensagem: "Não foi possível entrar. Confira os dados e tente novamente.",
    });

    render(<LoginForm loginAction={loginAction} />);

    await user.type(screen.getByLabelText("E-mail"), "pessoa@example.com");
    await user.type(screen.getByLabelText("Senha"), "senha-invalida");
    await user.click(screen.getByRole("button", { name: "Entrar" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Não foi possível entrar. Confira os dados e tente novamente.",
    );
    expect(
      screen.getByRole("link", { name: "Criar cadastro" }),
    ).toHaveAttribute("href", "/cadastro");
  });

  it("mostra carregamento durante o envio", async () => {
    const user = userEvent.setup();
    let resolveAction:
      ((value: { status: "ERRO"; mensagem: string }) => void) | undefined;
    const loginAction = vi.fn(
      () =>
        new Promise<{ status: "ERRO"; mensagem: string }>((resolve) => {
          resolveAction = resolve;
        }),
    );

    render(<LoginForm loginAction={loginAction} />);

    await user.type(
      screen.getByLabelText("E-mail"),
      "pessoa@cifraengenharia.com.br",
    );
    await user.type(screen.getByLabelText("Senha"), "senha-segura");
    await user.click(screen.getByRole("button", { name: "Entrar" }));

    const submitButton = screen.getByRole("button", { name: "Entrando..." });

    expect(submitButton).toBeDisabled();
    expect(submitButton.querySelector('[aria-hidden="true"]')).toBeInTheDocument();

    await act(async () => {
      resolveAction?.({ status: "ERRO", mensagem: "Erro genérico" });
    });
  });

  it("permite mostrar e ocultar a senha", async () => {
    const user = userEvent.setup();

    render(<LoginForm loginAction={vi.fn()} />);

    const passwordInput = screen.getByLabelText("Senha");

    expect(passwordInput).toHaveAttribute("type", "password");

    await user.click(screen.getByRole("button", { name: "Mostrar senha" }));

    expect(passwordInput).toHaveAttribute("type", "text");
    expect(
      screen.getByRole("button", { name: "Ocultar senha" }),
    ).toHaveAttribute("aria-pressed", "true");

    await user.click(screen.getByRole("button", { name: "Ocultar senha" }));

    expect(passwordInput).toHaveAttribute("type", "password");
  });
});
