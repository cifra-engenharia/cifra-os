import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { UsuarioSenhaDialog } from "./usuario-senha-dialog";
const password = "Synthetic-temporary-7!";
function fixture() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const invalidate = vi.spyOn(client, "invalidateQueries");
  const fetcher = vi.fn().mockResolvedValue(
    Response.json({
      temporaryPassword: password,
      expiresAt: "2026-11-03T20:00:00Z",
    }),
  );
  vi.stubGlobal("fetch", fetcher);
  function Harness() {
    const [open, setOpen] = useState(false);
    return (
      <QueryClientProvider client={client}>
        {open ? (
          <UsuarioSenhaDialog
            id="target"
            email="pessoa@empresa.test"
            onClose={() => setOpen(false)}
          />
        ) : (
          <button onClick={() => setOpen(true)}>Redefinir senha</button>
        )}
      </QueryClientProvider>
    );
  }
  render(<Harness />);
  return { client, invalidate, fetcher, user: userEvent.setup() };
}
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
describe("diálogo de redefinição de senha", () => {
  it("exige confirmação, emite sem cache, atualiza detalhe e limpa segredo ao fechar", async () => {
    const f = fixture();
    await f.user.click(screen.getByRole("button", { name: "Redefinir senha" }));
    expect(screen.getByRole("dialog")).toHaveAccessibleName("Redefinir senha");
    expect(f.fetcher).not.toHaveBeenCalled();
    expect(
      screen.getByRole("button", { name: "Confirmar redefinição" }),
    ).toBeDisabled();
    await f.user.type(
      screen.getByLabelText("Motivo (opcional)"),
      "Pedido da pessoa",
    );
    await f.user.click(screen.getByRole("checkbox"));
    await f.user.click(
      screen.getByRole("button", { name: "Confirmar redefinição" }),
    );
    expect(await screen.findByText(password)).toBeVisible();
    expect(f.fetcher).toHaveBeenCalledWith(
      "/api/administracao/usuarios/target/redefinir-senha",
      expect.objectContaining({
        method: "POST",
        cache: "no-store",
        body: JSON.stringify({ confirmado: true, motivo: "Pedido da pessoa" }),
      }),
    );
    expect(f.invalidate).toHaveBeenCalled();
    expect(JSON.stringify(f.client.getQueryCache().getAll())).not.toContain(
      password,
    );
    expect(f.client.getMutationCache().getAll()).toHaveLength(0);
    await f.user.click(screen.getByRole("button", { name: "Fechar" }));
    await f.user.click(screen.getByRole("button", { name: "Redefinir senha" }));
    expect(screen.queryByText(password)).not.toBeInTheDocument();
    expect(screen.getByRole("checkbox")).not.toBeChecked();
  });
  it("bloqueia envio duplicado e não repete automaticamente se a resposta se perder", async () => {
    const f = fixture();
    let reject!: (error: Error) => void;
    f.fetcher.mockReturnValue(
      new Promise((_, no) => {
        reject = no;
      }),
    );
    await f.user.click(screen.getByRole("button", { name: "Redefinir senha" }));
    await f.user.click(screen.getByRole("checkbox"));
    const form = screen
      .getByRole("button", { name: "Confirmar redefinição" })
      .closest("form")!;
    fireEvent.submit(form);
    fireEvent.submit(form);
    expect(f.fetcher).toHaveBeenCalledTimes(1);
    reject(new Error("lost"));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "nova confirmação",
    );
    await waitFor(() => expect(screen.getByRole("checkbox")).not.toBeChecked());
    expect(
      screen.getByRole("button", { name: "Confirmar redefinição" }),
    ).toBeDisabled();
    expect(f.fetcher).toHaveBeenCalledTimes(1);
  });
  it("não mostra payload de erro do servidor como senha", async () => {
    const f = fixture();
    f.fetcher.mockResolvedValue(
      Response.json(
        { mensagem: "Acesso não autorizado.", temporaryPassword: password },
        { status: 403 },
      ),
    );
    await f.user.click(screen.getByRole("button", { name: "Redefinir senha" }));
    await f.user.click(screen.getByRole("checkbox"));
    await f.user.click(
      screen.getByRole("button", { name: "Confirmar redefinição" }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Acesso não autorizado.",
    );
    expect(screen.queryByText(password)).not.toBeInTheDocument();
  });
});
