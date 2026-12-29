import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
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
  podeConsultarAcessos = false,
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
      <PerfisPage podeConsultarAcessos={podeConsultarAcessos} />
    </QueryClientProvider>,
  );
  return fetch;
}
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
describe("gerenciamento de perfis", () => {
  it("mantém Portais visível e abre a edição pelo menu da linha", async () => {
    const user = userEvent.setup();
    setup(true, true, true, true);
    const tabela = within(await screen.findByRole("table"));
    expect(
      tabela.getByRole("link", { name: "Portais do perfil Operador" }),
    ).toBeVisible();
    const trigger = tabela.getByRole("button", {
      name: "Mais ações de Operador",
    });
    await user.click(trigger);
    expect(
      screen.getByRole("menuitem", { name: "Permissões de Operador" }),
    ).toBeVisible();
    await user.click(screen.getByRole("menuitem", { name: "Editar Operador" }));
    expect(await screen.findByRole("textbox", { name: "Nome" })).toHaveValue(
      "Operador",
    );
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    await waitFor(() => expect(trigger).toHaveFocus());
  });
  it("oferece nova tentativa quando a consulta de perfis falha", async () => {
    const browserUser = userEvent.setup();
    const fetch = vi
      .fn()
      .mockImplementation(() =>
        response({ mensagem: "Falha na consulta" }, 500),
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
    await browserUser.click(
      await screen.findByRole("button", { name: "Tentar novamente" }),
    );
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
    expect(
      screen.queryByRole("link", { name: "Atribuir perfis a um usuário" }),
    ).toBeNull();
  });
  it("oferece permissões independentemente de editar cadastro e status", async () => {
    setup(false, false, true);
    const tabela = within(await screen.findByRole("table"));
    expect(
      tabela.getByRole("button", { name: "Permissões de Operador" }),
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
    const tabela = within(await screen.findByRole("table"));
    expect(tabela.getByText("Operador")).toBeVisible();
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
  it("foca os resultados quando o perfil editado sai da lista", async () => {
    const requisicao = setup();
    const user = userEvent.setup();
    const tabela = within(await screen.findByRole("table"));
    await user.click(tabela.getByRole("button", { name: "Editar Operador" }));
    const nome = screen.getByRole("textbox", { name: "Nome" });
    await user.clear(nome);
    await user.type(nome, "Outro perfil");
    requisicao.mockResolvedValueOnce(Response.json({})).mockImplementation(() =>
      response({
        items: [],
        total: 0,
        pagina: 1,
        totalPages: 1,
        capabilities: { gerenciar: true, alterarStatus: true },
      }),
    );
    await user.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() =>
      expect(
        screen.getByRole("heading", { name: "Perfis cadastrados" }),
      ).toHaveFocus(),
    );
  });
  it("identifica a origem nos links de Portais da tabela e dos cartões", async () => {
    setup(false, false, false, true);
    for (const container of [
      await screen.findByRole("table"),
      screen.getByRole("article"),
    ]) {
      expect(
        within(container).getByRole("link", {
          name: "Portais do perfil Operador",
        }),
      ).toHaveAttribute(
        "href",
        "/gti/perfis-permissoes/perfil/portais?origem=perfis",
      );
    }
  });
  it("pagina mantendo a busca e move o foco para o início dos resultados", async () => {
    const fetch = setup(false, false);
    const user = userEvent.setup();
    await screen.findByRole("table");
    fetch.mockImplementation((url: string) => {
      const pagina = Number(
        new URL(url, "http://localhost").searchParams.get("pagina"),
      );
      return response({
        items: [perfil],
        total: 25,
        pagina,
        totalPages: 2,
        capabilities: {
          gerenciar: false,
          alterarStatus: false,
          gerenciarPermissoes: false,
        },
      });
    });
    await user.type(
      screen.getByRole("searchbox", { name: "Buscar por nome" }),
      "Oper",
    );
    await user.click(screen.getByRole("button", { name: "Filtrar" }));
    const proxima = screen.getByRole("button", { name: "Próxima" });
    await waitFor(() => expect(proxima).toBeEnabled());
    await user.click(proxima);
    expect(await screen.findByText(/Página 2 de 2/)).toBeVisible();
    expect(
      screen.getByRole("heading", { name: "Perfis cadastrados" }),
    ).toHaveFocus();
    expect(fetch).toHaveBeenLastCalledWith(
      "/api/gti/perfis?busca=Oper&status=TODOS&pagina=2",
      expect.objectContaining({ method: "GET" }),
    );
  });
  it("mostra usuários e cancelar não grava; confirmação envia a prévia", async () => {
    const fetch = setup();
    const user = userEvent.setup();
    const tabela = within(await screen.findByRole("table"));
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
    const trigger = tabela.getByRole("button", { name: "Inativar Operador" });
    await user.click(trigger);
    expect(await screen.findByText("pessoa@example.test")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    await waitFor(() => expect(trigger).toHaveFocus());
    expect(
      fetch.mock.calls.some(([, options]) => options.method === "PATCH"),
    ).toBe(false);
    await user.click(trigger);
    await screen.findByText("pessoa@example.test");
    await user.click(
      screen.getByRole("button", { name: "Confirmar alteração" }),
    );
    await waitFor(() =>
      expect(fetch).toHaveBeenCalledWith(
        "/api/gti/perfis/perfil/status",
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
    await screen.findByRole("table");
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
it("mantém a consulta mais recente quando a anterior termina depois", async () => {
  const fetch = setup(false, false);
  await screen.findByRole("table");
  const result = (nome: string) =>
    response({
      items: [{ ...perfil, nome }],
      total: 1,
      pagina: 1,
      totalPages: 1,
      capabilities: {
        gerenciar: false,
        alterarStatus: false,
        gerenciarPermissoes: false,
      },
    });
  let finish!: (value: Response) => void;
  const slow = new Promise<Response>((resolve) => {
    finish = resolve;
  });
  fetch
    .mockImplementationOnce(() => slow)
    .mockImplementationOnce(() => result("Mais recente"));
  const user = userEvent.setup();
  const input = screen.getByRole("searchbox");
  await user.type(input, "antigo{enter}");
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
  const next = screen.getByRole("searchbox");
  await user.clear(next);
  await user.type(next, "recente{enter}");
  await screen.findAllByText("Mais recente");
  finish(await result("Anterior atrasado"));
  await slow;
  await waitFor(() =>
    expect(screen.getByRole("searchbox")).toHaveValue("recente"),
  );
  expect(screen.queryByText("Anterior atrasado")).not.toBeInTheDocument();
  expect(screen.getAllByText("Mais recente").length).toBeGreaterThan(0);
}, 15000);
