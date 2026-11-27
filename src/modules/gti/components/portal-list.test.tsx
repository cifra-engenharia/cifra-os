import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { toast } from "@/components/ui/toast";
import { PortalList } from "./portal-list";

const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

const portais = [
  { id: "um", nome: "Licitações", ativo: true, versao: 2, versaoAcessos: 1 },
  { id: "dois", nome: "Chamados", ativo: false, versao: 1, versaoAcessos: 0 },
];
const props = {
  portais,
  podeCriar: true,
  podeEditar: true,
  podeExcluir: true,
  podeAlterarStatus: true,
  apenasAcessos: false,
};

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("combina busca sem distinção de acentos e caixa com o filtro de situação", async () => {
  const usuario = userEvent.setup();
  render(<PortalList {...props} />);
  expect(screen.getByRole("button", { name: "Ativos" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  expect(screen.getAllByRole("listitem")).toHaveLength(1);
  const busca = screen.getByRole("searchbox", {
    name: "Buscar pelo nome do portal",
  });
  await usuario.type(busca, "  LICITACOES  ");
  expect(screen.getByRole("link", { name: "Licitações" })).toBeVisible();
  expect(
    screen.queryByRole("link", { name: "Chamados" }),
  ).not.toBeInTheDocument();
  await usuario.click(screen.getByRole("button", { name: "Inativos" }));
  expect(screen.getByText("Nenhum portal encontrado.")).toBeVisible();
  await usuario.click(screen.getByRole("button", { name: "Limpar filtros" }));
  expect(busca).toHaveFocus();
  expect(screen.getByRole("button", { name: "Todos" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await usuario.click(screen.getByRole("button", { name: "Ativos" }));
  expect(screen.getAllByRole("listitem")).toHaveLength(1);
  expect(
    screen.getByRole("link", { name: "Editar Licitações" }),
  ).toHaveAttribute("href", "/gti/portais/um");
});

it("permite cancelar com Escape, mantém a linha em caso de conflito e retira a linha só após confirmação bem-sucedida", async () => {
  const usuario = userEvent.setup();
  const requisicao = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json({ mensagem: "O cadastro mudou." }, { status: 409 }),
    )
    .mockResolvedValueOnce(Response.json({ id: "um" }));
  vi.stubGlobal("fetch", requisicao);
  render(<PortalList {...props} />);
  const excluir = screen.getByRole("button", { name: "Excluir Licitações" });
  await usuario.click(excluir);
  const dialogo = await screen.findByRole("dialog", {
    name: "Excluir portal?",
  });
  expect(dialogo).toHaveTextContent("Licitações");
  await waitFor(() =>
    expect(
      within(dialogo).getByRole("button", { name: "Cancelar" }),
    ).toHaveFocus(),
  );
  expect(requisicao).not.toHaveBeenCalled();
  await usuario.keyboard("{Escape}");
  await waitFor(() => expect(excluir).toHaveFocus());
  expect(requisicao).not.toHaveBeenCalled();

  await usuario.click(excluir);
  await usuario.click(screen.getByRole("button", { name: "Excluir portal" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "O cadastro mudou.",
  );
  expect(screen.getByRole("button", { name: "Excluir portal" })).toBeDisabled();
  expect(requisicao).toHaveBeenCalledWith(
    "/api/gti/portais/um",
    expect.objectContaining({
      method: "DELETE",
      body: JSON.stringify({ versao: 2, versaoAcessos: 1 }),
    }),
  );
  await usuario.click(screen.getByRole("button", { name: "Cancelar" }));
  expect(excluir).toBeVisible();

  await usuario.click(excluir);
  await usuario.click(screen.getByRole("button", { name: "Excluir portal" }));
  expect(
    screen.queryByRole("link", { name: "Licitações" }),
  ).not.toBeInTheDocument();
  await waitFor(() => expect(screen.getByRole("searchbox")).toHaveFocus());
  await usuario.click(screen.getByRole("button", { name: "Inativos" }));
  expect(screen.getByRole("link", { name: "Chamados" })).toBeVisible();
});

it("mantém a navegação de quem gerencia somente os acessos", () => {
  render(
    <PortalList
      {...props}
      podeCriar={false}
      podeEditar={false}
      podeExcluir={false}
      podeAlterarStatus={false}
      apenasAcessos
    />,
  );
  const linha = screen.getByRole("link", { name: "Licitações Ativo" });
  expect(linha).toHaveAttribute(
    "href",
    "/gti/portais/um/perfis?origem=portais",
  );
  expect(within(linha).getByText("Ativo")).toBeVisible();
  expect(
    screen.queryByRole("link", { name: /^Editar/ }),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: /^Excluir/ }),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: /^(Ativar|Inativar) / }),
  ).not.toBeInTheDocument();
});

it("ativa após confirmação, mantém os requisitos do servidor e atualiza a lista e a versão", async () => {
  const usuario = userEvent.setup();
  const aviso = vi.spyOn(toast, "warning");
  const primeiraResposta = Promise.withResolvers<Response>();
  const requisicao = vi
    .fn()
    .mockReturnValueOnce(primeiraResposta.promise)
    .mockResolvedValueOnce(
      Response.json({
        ativo: true,
        versao: 2,
        aviso: "Nenhum perfil possui acesso",
      }),
    )
    .mockResolvedValueOnce(
      Response.json({ ativo: false, versao: 3, aviso: null }),
    );
  vi.stubGlobal("fetch", requisicao);
  render(<PortalList {...props} />);
  await usuario.click(screen.getByRole("button", { name: "Inativos" }));
  await usuario.click(screen.getByRole("button", { name: "Ativar Chamados" }));
  const dialogo = await screen.findByRole("dialog", { name: "Ativar portal?" });
  expect(dialogo).toHaveTextContent("Chamados");
  expect(requisicao).not.toHaveBeenCalled();
  const confirmar = within(dialogo).getByRole("button", {
    name: "Ativar portal",
  });
  await usuario.click(confirmar);
  expect(within(dialogo).getByRole("status")).toHaveTextContent(
    "Alterando a situação do portal.",
  );
  primeiraResposta.resolve(
    Response.json({ mensagem: "Informe a descrição curta." }, { status: 400 }),
  );
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Informe a descrição curta.",
  );
  expect(requisicao).toHaveBeenCalledWith(
    "/api/gti/portais/dois/status",
    expect.objectContaining({
      method: "PATCH",
      body: JSON.stringify({ ativo: true, versao: 1 }),
    }),
  );
  await usuario.click(confirmar);
  await waitFor(() => expect(dialogo).not.toBeInTheDocument());
  expect(aviso).toHaveBeenCalledWith("Nenhum perfil possui acesso", {
    title: "Portal ativado.",
  });
  expect(
    screen.queryByRole("link", { name: "Chamados" }),
  ).not.toBeInTheDocument();
  await usuario.click(screen.getByRole("button", { name: "Ativos" }));
  await usuario.click(
    screen.getByRole("button", { name: "Inativar Chamados" }),
  );
  await usuario.click(screen.getByRole("button", { name: "Inativar portal" }));
  expect(requisicao).toHaveBeenLastCalledWith(
    "/api/gti/portais/dois/status",
    expect.objectContaining({
      method: "PATCH",
      body: JSON.stringify({ ativo: false, versao: 2 }),
    }),
  );
  expect(
    screen.queryByRole("link", { name: "Chamados" }),
  ).not.toBeInTheDocument();
});

it("impede outra confirmação quando a situação ou versão mudou", async () => {
  const usuario = userEvent.setup();
  const requisicao = vi
    .fn()
    .mockResolvedValue(
      Response.json(
        { mensagem: "A situação ou versão mudou." },
        { status: 409 },
      ),
    );
  vi.stubGlobal("fetch", requisicao);
  render(<PortalList {...props} />);
  await usuario.click(
    screen.getByRole("button", { name: "Inativar Licitações" }),
  );
  const confirmar = screen.getByRole("button", { name: "Inativar portal" });
  await usuario.click(confirmar);
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "A situação ou versão mudou.",
  );
  expect(confirmar).toBeDisabled();
  expect(refresh).toHaveBeenCalledOnce();
});
