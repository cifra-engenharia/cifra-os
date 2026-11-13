import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  UsuariosPageContent,
  type UsuariosPageData,
} from "./usuarios-page-content";
import { usuarioQueryKeys } from "../usuarios.queries";
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
import { UltimoLogin } from "./ultimo-login";
afterEach(cleanup);
it("mostra ausência sem inventar data", () => {
  render(<UltimoLogin value={null} />);
  expect(screen.getByText("Indisponível")).toBeVisible();
});
it("formata no fuso do navegador e preserva o instante ISO", () => {
  const value = "2026-11-13T02:30:00.000Z";
  render(<UltimoLogin value={value} />);
  const expected = new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(value));
  expect(screen.getByText(expected)).toHaveAttribute("datetime", value);
});

it.each([null, "2026-11-13T02:30:00.000Z"])(
  "lista e drawer exibem o mesmo valor: %s",
  async (ultimoLogin) => {
    const user = {
      id: "target",
      nome: "Pessoa de teste",
      email: "teste@empresa.test",
      funcionario: null,
      tipo: "REGULAR" as const,
      status: "ATIVO" as const,
      perfis: [],
      ultimoLogin,
    };
    const client = new QueryClient({
      defaultOptions: { queries: { staleTime: Infinity, retry: false } },
    });
    client.setQueryData(usuarioQueryKeys.detail(user.id), {
      ...user,
      permissoesEfetivas: [],
      senhaTemporaria: null,
      historico: [],
      capabilities: { redefinirSenha: false },
    });
    const data: UsuariosPageData = {
      items: [user],
      references: { perfis: [], funcionarios: [] },
      total: 1,
      pagina: 1,
      totalPages: 1,
      filters: {
        busca: "",
        status: "TODOS",
        tipo: "TODOS",
        perfilId: null,
        funcionarioId: null,
      },
      capabilities: {
        criar: false,
        editar: false,
        alterarStatus: false,
        gerenciarPerfis: false,
      },
    };
    render(
      <QueryClientProvider client={client}>
        <UsuariosPageContent {...data} />
      </QueryClientProvider>,
    );
    const expected = ultimoLogin
      ? new Intl.DateTimeFormat("pt-BR", {
          dateStyle: "short",
          timeStyle: "short",
        }).format(new Date(ultimoLogin))
      : "Indisponível";
    expect(screen.getByText(expected)).toBeVisible();
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: "Detalhes" }));
    expect(await screen.findAllByText(expected)).toHaveLength(2);
  },
);
