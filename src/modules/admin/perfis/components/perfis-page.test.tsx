import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PerfisPage } from "./perfis-page";

const perfil = {
  id: "perfil",
  nome: "Operador",
  descricao: null,
  ativo: true,
  versao: 1,
  createdAt: "2026-10-02T12:00:00Z",
  updatedAt: "2026-10-02T12:00:00Z",
};
function response(data: unknown, status = 200) {
  return Promise.resolve(new Response(JSON.stringify(data), { status }));
}
function setup(
  gerenciar = true,
  alterarStatus = true,
  gerenciarPermissoes = false,
) {
  const fetch = vi.fn().mockImplementation(() =>
    response({
      items: [perfil],
      total: 1,
      pagina: 1,
      totalPages: 1,
      capabilities: { gerenciar, alterarStatus, gerenciarPermissoes },
    }),
  );
  vi.stubGlobal("fetch", fetch);
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <PerfisPage />
    </QueryClientProvider>,
  );
  return fetch;
}
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
describe("gerenciamento de perfis", () => {
  it("oferece permissões independentemente de editar cadastro e status", async () => {
    setup(false, false, true);
    expect(
      await screen.findByRole("button", { name: "Permissões de Operador" }),
    ).toBeVisible();
    expect(
      screen.queryByRole("button", { name: "Editar Operador" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Inativar Operador" }),
    ).not.toBeInTheDocument();
  });
  it("consulta sem oferecer mutações sem permissão", async () => {
    setup(false, false);
    expect(await screen.findByText("Operador")).toBeVisible();
    expect(
      screen.queryByRole("button", { name: "Permissões de Operador" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Criar perfil" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Inativar Operador" }),
    ).not.toBeInTheDocument();
  });
  it("mostra usuários e cancelar não grava; confirmação envia a prévia", async () => {
    const fetch = setup();
    const user = userEvent.setup();
    await screen.findByText("Operador");
    const preview = {
      perfil,
      ativo: false,
      impacto: "digest",
      usuarios: [
        {
          id: "u",
          email: "pessoa@example.test",
          tipoUsuario: "REGULAR",
          statusAntes: "ATIVO",
          statusDepois: "AGUARDANDO_ACESSO",
          temOutroPerfilAtivo: false,
        },
      ],
    };
    fetch.mockImplementation((url: string) =>
      url.endsWith("/impacto")
        ? response(preview)
        : response({
            items: [perfil],
            total: 1,
            pagina: 1,
            totalPages: 1,
            capabilities: { gerenciar: true, alterarStatus: true },
          }),
    );
    await user.click(screen.getByRole("button", { name: "Inativar Operador" }));
    expect(await screen.findByText("pessoa@example.test")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(
      fetch.mock.calls.some(([, options]) => options.method === "PATCH"),
    ).toBe(false);
    await user.click(screen.getByRole("button", { name: "Inativar Operador" }));
    await screen.findByText("pessoa@example.test");
    await user.click(
      screen.getByRole("button", { name: "Confirmar alteração" }),
    );
    await waitFor(() =>
      expect(fetch).toHaveBeenCalledWith(
        "/api/administracao/perfis/perfil/status",
        expect.objectContaining({
          method: "PATCH",
          body: JSON.stringify({
            ativo: false,
            versao: 1,
            confirmado: true,
            impacto: "digest",
          }),
        }),
      ),
    );
  });
  it("oferece reativação explícita do duplicado inativo e trata conflito", async () => {
    const fetch = setup();
    const user = userEvent.setup();
    await screen.findByText("Operador");
    await user.click(screen.getByRole("button", { name: "Criar perfil" }));
    await user.type(screen.getByLabelText("Nome"), "Existente");
    fetch.mockImplementationOnce(() =>
      response(
        { mensagem: "Já existe", existente: { ...perfil, ativo: false } },
        409,
      ),
    );
    await user.click(screen.getByRole("button", { name: "Salvar" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Já existe");
    expect(
      screen.getByRole("button", {
        name: "Reativar perfil existente: Operador",
      }),
    ).toBeVisible();
    expect(
      fetch.mock.calls.some(([url]) => String(url).endsWith("/status")),
    ).toBe(false);
  });
});
