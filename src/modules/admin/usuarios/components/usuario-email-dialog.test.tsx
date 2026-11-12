import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { UsuarioEmailDialog } from "./usuario-email-dialog";
const current = "anterior@cifraengenharia.com.br",
  next = "novo@cifraengenharia.com.br";
function fixture() {
  const request = vi
    .fn<(path: string, method?: string, body?: unknown) => Promise<unknown>>()
    .mockResolvedValue({ email: current, versao: 2, operacao: null });
  const onSaved = vi.fn(),
    onClose = vi.fn();
  render(
    <UsuarioEmailDialog
      id="u"
      request={request}
      onSaved={onSaved}
      onClose={onClose}
    />,
  );
  return { request, onSaved, onClose, user: userEvent.setup() };
}
afterEach(cleanup);
describe("alteração de e-mail", () => {
  it("DAN-61 impede segundo envio enquanto a primeira resposta está pendente", async () => {
    const f = fixture();
    await f.user.type(await screen.findByLabelText("Novo e-mail"), next);
    await f.user.click(
      screen.getByRole("button", { name: "Conferir alteração" }),
    );
    let finish!: (value: unknown) => void;
    f.request.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    await f.user.dblClick(
      screen.getByRole("button", { name: "Confirmar alteração" }),
    );
    expect(f.request).toHaveBeenCalledTimes(2); // preview and exactly one write
    expect(
      screen.getByRole("button", { name: "Repetir operação" }),
    ).toBeDisabled();
    finish({ resultado: "CONCLUIDA" });
    await waitFor(() => expect(f.onSaved).toHaveBeenCalledTimes(1));
  });
  it("mostra os dois endereços e cancelar não grava", async () => {
    const f = fixture();
    await f.user.type(await screen.findByLabelText("Novo e-mail"), next);
    await f.user.click(
      screen.getByRole("button", { name: "Conferir alteração" }),
    );
    expect(screen.getByText(current)).toBeVisible();
    expect(screen.getByText(next)).toBeVisible();
    await f.user.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(f.onClose).toHaveBeenCalled();
    expect(f.request).toHaveBeenCalledTimes(1);
  });
  it("só grava após confirmação explícita", async () => {
    const f = fixture();
    await f.user.type(await screen.findByLabelText("Novo e-mail"), next);
    await f.user.click(
      screen.getByRole("button", { name: "Conferir alteração" }),
    );
    expect(f.request).toHaveBeenCalledTimes(1);
    await f.user.click(
      screen.getByRole("button", { name: "Confirmar alteração" }),
    );
    await waitFor(() => expect(f.onSaved).toHaveBeenCalled());
    expect(f.request).toHaveBeenLastCalledWith(
      "/u/email",
      "PATCH",
      expect.objectContaining({
        emailAnterior: current,
        emailNovo: next,
        confirmado: true,
        versao: 2,
        operacaoId: expect.any(String),
      }),
    );
  });
  it("resposta perdida permite repetir com a mesma chave e os mesmos endereços", async () => {
    const f = fixture();
    await f.user.type(await screen.findByLabelText("Novo e-mail"), next);
    await f.user.click(
      screen.getByRole("button", { name: "Conferir alteração" }),
    );
    f.request.mockRejectedValueOnce(new Error("Falha de conexão."));
    await f.user.click(
      screen.getByRole("button", { name: "Confirmar alteração" }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Falha de conexão.",
    );
    const body = f.request.mock.calls[1][2];
    await f.user.click(
      screen.getByRole("button", { name: "Repetir operação" }),
    );
    await waitFor(() => expect(f.onSaved).toHaveBeenCalled());
    expect(f.request.mock.calls[2][2]).toEqual(body);
  });
});
