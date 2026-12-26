import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  UsuariosPageContent,
  type UsuariosPageData,
} from "./usuarios-page-content";

const { push, replace, refresh, request } = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
  refresh: vi.fn(),
  request: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace, refresh }),
}));
vi.mock("@/modules/auth/incorporacao/fetch-with-access-context", () => ({
  fetchWithAccessContext: request,
}));

const email = "ana@example.test";
const page: UsuariosPageData = {
  items: [
    {
      id: "usuario-ana",
      nome: "Ana",
      fotoId: "usuario-ana",
      email,
      funcionario: null,
      status: "ATIVO",
      tipo: "REGULAR",
      perfis: [],
      ultimoLogin: null,
    },
  ],
  references: { perfis: [], funcionarios: [] },
  total: 45,
  pagina: 2,
  totalPages: 3,
  filters: {
    busca: "Ana",
    status: "ATIVO",
    tipo: "REGULAR",
    perfilId: null,
    funcionarioId: null,
  },
  capabilities: {
    criar: false,
    editar: false,
    alterarStatus: false,
    gerenciarPerfis: true,
  },
};

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("gerenciar perfis na lista de usuários", () => {
  it("agrupa apenas ações permitidas e mantém detalhes visíveis", async () => {
    request
      .mockResolvedValueOnce(new Response(null, { status: 404 }))
      .mockResolvedValueOnce(
        Response.json({
          usuario: {
            email,
            tipoUsuario: "REGULAR",
            status: "ATIVO",
            perfilIds: [],
          },
          catalogo: [{ id: "operador", nome: "Operador", ativo: true }],
        }),
      );
    const user = userEvent.setup();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <UsuariosPageContent
          {...page}
          capabilities={{ ...page.capabilities, editar: true }}
        />
      </QueryClientProvider>,
    );
    expect(screen.getByRole("button", { name: "Detalhes" })).toBeVisible();
    const trigger = screen.getByRole("button", { name: "Mais ações de Ana" });
    trigger.focus();
    await user.keyboard("{ArrowDown}");
    expect(
      screen.getByRole("menuitem", { name: "Alterar e-mail" }),
    ).toBeVisible();
    expect(
      screen.queryByRole("menuitem", { name: "Alterar status" }),
    ).toBeNull();
    expect(screen.queryByRole("menuitem", { name: "Incorporar" })).toBeNull();
    await waitFor(() =>
      expect(
        screen.getByRole("menuitem", { name: "Gerenciar perfis" }),
      ).toHaveFocus(),
    );
    await user.keyboard("{ArrowDown}");
    expect(
      screen.getByRole("menuitem", { name: "Alterar e-mail" }),
    ).toHaveFocus();
    await user.keyboard("{ArrowUp}{Enter}");
    expect(
      await screen.findByRole("dialog", { name: "Gerenciar perfis" }),
    ).toBeVisible();
    await user.click(await screen.findByRole("button", { name: "Cancelar" }));
    await waitFor(() => expect(trigger).toHaveFocus());
  });
  it.each(["gti", "administracao"] as const)(
    "mantém a lista, os filtros e a página ao abrir e fechar em %s",
    async (origem) => {
      request
        .mockResolvedValueOnce(new Response(null, { status: 404 }))
        .mockResolvedValue(
          Response.json({
            usuario: {
              email,
              tipoUsuario: "REGULAR",
              status: "ATIVO",
              perfilIds: [],
            },
            catalogo: [{ id: "operador", nome: "Operador", ativo: true }],
          }),
        );
      const user = userEvent.setup();
      const client = new QueryClient();
      render(
        <QueryClientProvider client={client}>
          <UsuariosPageContent {...page} origem={origem} />
        </QueryClientProvider>,
      );
      const trigger = screen.getByRole("button", { name: "Gerenciar perfis" });
      const userCell = screen.getByText("Ana").closest("td");
      expect(userCell).not.toHaveTextContent("52998224725");
      const table = screen.getByRole("table");
      const search = screen.getByRole("textbox", {
        name: "Buscar por nome ou e-mail",
      });
      const pagination = screen.getByText("Página 2 de 3");

      await user.click(trigger);
      expect(
        await screen.findByRole("dialog", { name: "Gerenciar perfis" }),
      ).toBeVisible();
      expect(
        await screen.findByRole("checkbox", { name: "Operador" }),
      ).toBeEnabled();
      expect(request).toHaveBeenCalledWith(
        "/api/gti/usuarios/usuario-ana/perfis",
        expect.objectContaining({ method: "GET" }),
      );
      expect(table).toBeVisible();
      expect(pagination).toBeVisible();

      await user.click(screen.getByRole("button", { name: "Cancelar" }));
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      expect(screen.getByRole("table")).toBe(table);
      expect(search).toHaveValue("Ana");
      expect(
        screen.getByRole("combobox", { name: "Filtrar por status" }),
      ).toHaveTextContent("Ativo");
      expect(pagination).toBeVisible();
      await waitFor(() => expect(trigger).toHaveFocus());
      expect(push).not.toHaveBeenCalled();
      expect(replace).not.toHaveBeenCalled();
      expect(refresh).not.toHaveBeenCalled();
    },
  );
});
