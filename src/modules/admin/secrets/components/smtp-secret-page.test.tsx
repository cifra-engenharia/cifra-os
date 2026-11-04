import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { SmtpSecretPage } from "./smtp-secret-page";
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
it("mostra erro do gateway junto ao formulário e direciona foco ao feedback", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(Response.json(null))
      .mockResolvedValueOnce(
        Response.json({ mensagem: "Origem inválida." }, { status: 403 }),
      ),
  );
  render(<SmtpSecretPage />);
  fireEvent.change(
    await screen.findByLabelText("Nova senha SMTP (obrigatória)"),
    { target: { value: "ficticia" } },
  );
  fireEvent.click(screen.getByRole("button", { name: "Validar e salvar" }));
  const feedback = await screen.findByRole("alert");
  expect(feedback).toHaveTextContent("Origem inválida.");
  await waitFor(() => expect(feedback).toHaveFocus());
});
it("limpa a senha após envio e nunca persiste em storage", async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(Response.json(null))
    .mockResolvedValueOnce(
      Response.json({ mensagem: "Recusada" }, { status: 400 }),
    );
  vi.stubGlobal("fetch", fetch);
  const local = vi.spyOn(Storage.prototype, "setItem");
  render(<SmtpSecretPage />);
  const field = await screen.findByLabelText("Nova senha SMTP (obrigatória)");
  fireEvent.change(field, { target: { value: "smtp-ficticia-privada" } });
  fireEvent.click(screen.getByRole("button", { name: "Validar e salvar" }));
  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent("Recusada"),
  );
  expect(field).toHaveValue("");
  expect(local).not.toHaveBeenCalled();
  expect(document.body.textContent).not.toContain("smtp-ficticia-privada");
  local.mockRestore();
});
it("cadastro bem-sucedido mostra metadados, ativação e confirmação visível", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(Response.json(null))
      .mockResolvedValueOnce(
        Response.json({
          versao: 1,
          revisao: 1,
          status: "VALIDA",
          ativa: false,
          createdAt: "2026-11-04T12:00:00Z",
          updatedAt: "2026-11-04T12:00:00Z",
          validatedAt: "2026-11-04T12:00:00Z",
          responsavelId: "responsavel-ficticio",
          responsavelNome: "Maria Silva",
        }),
      ),
  );
  render(<SmtpSecretPage />);
  fireEvent.change(
    await screen.findByLabelText("Nova senha SMTP (obrigatória)"),
    { target: { value: "ficticia" } },
  );
  fireEvent.click(screen.getByRole("button", { name: "Validar e salvar" }));
  const result = await screen.findByRole("status");
  expect(result).toHaveTextContent("Senha validada e salva.");
  await waitFor(() => expect(result).toHaveFocus());
  expect(screen.getByText("Validada")).toBeVisible();
  expect(screen.getByText("Maria Silva")).toBeVisible();
  expect(screen.queryByText("responsavel-ficticio")).not.toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Ativar senha administrada" }),
  ).toBeDisabled();
  fireEvent.click(
    screen.getByRole("checkbox", { name: /Confirmo o uso exclusivo/ }),
  );
  expect(
    screen.getByRole("button", { name: "Ativar senha administrada" }),
  ).toBeEnabled();
});
