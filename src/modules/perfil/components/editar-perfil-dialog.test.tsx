import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { EditarPerfilDialog } from "./editar-perfil-dialog";

const refresh = vi.fn();
const fetchWithAccessContext = vi.hoisted(() => vi.fn());

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh }),
}));

vi.mock("@/modules/auth/incorporacao/fetch-with-access-context", () => ({
  fetchWithAccessContext,
}));

function renderDialog(open = true, onOpenChange = vi.fn()) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <EditarPerfilDialog open={open} onOpenChange={onOpenChange} />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.resetAllMocks();
});

afterEach(cleanup);

describe("EditarPerfilDialog", () => {
  it("separa a senha e conserva a edição local", async () => {
    const u = userEvent.setup();
    const data = {
      id: "abc",
      nome: "Ana",
      email: "ana@empresa.test",
      versao: 1,
      exibirFoto: false,
      temVinculo: false,
      podeAlterarSenha: true,
    };
    fetchWithAccessContext
      .mockResolvedValueOnce(Response.json(data))
      .mockResolvedValueOnce(Response.json({ estado: "CONCLUIDA" }))
      .mockResolvedValueOnce(Response.json(data));
    renderDialog();
    expect(
      await screen.findByLabelText("Exibir minha foto do RH"),
    ).toBeDisabled();
    await u.type(screen.getByLabelText("Nome"), " Silva");
    await u.type(screen.getByLabelText("Senha atual"), "anterior");
    await u.type(screen.getByLabelText("Senha nova"), "outrasenha");
    await u.click(screen.getByRole("button", { name: "Alterar senha" }));
    expect(
      await screen.findByText("Senha alterada com sucesso."),
    ).toBeVisible();
    expect(screen.getByLabelText("Nome")).toHaveValue("Ana Silva");
    expect(screen.getByLabelText("Senha nova")).toHaveValue("");
    await u.click(screen.getByRole("button", { name: "Salvar perfil" }));
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(fetchWithAccessContext.mock.calls[1][0]).toBe("/api/perfil/senha");
    expect(fetchWithAccessContext.mock.calls[2][1].body).not.toContain("senha");
  });
  it("desabilita os campos de senha durante incorporação", async () => {
    fetchWithAccessContext.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          id: "11111111-1111-4111-8111-111111111111",
          nome: "Maria Silva",
          email: "maria@cifraengenharia.com.br",
          telefoneFuncional: null,
          exibirFoto: false,
          temVinculo: false,
          versao: 1,
          podeAlterarSenha: false,
        }),
        { status: 200 },
      ),
    );

    renderDialog();

    expect(await screen.findByLabelText("Senha atual")).toBeDisabled();
    expect(screen.getByLabelText("Senha nova")).toBeDisabled();
    expect(
      screen.getByLabelText("Exibir minha foto do RH"),
    ).toBeInTheDocument();
  });
});
