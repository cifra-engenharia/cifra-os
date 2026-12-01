import {
  act,
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { toast, Toaster } from "@/components/ui/toast";
import type { PortalDetalhe } from "../portais.repository";
import { PortalEditor } from "./portal-editor";

const { push, refresh } = vi.hoisted(() => ({
  push: vi.fn(),
  refresh: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, refresh }),
}));

const portal = {
  id: "c1c7eec1-615e-4619-8b49-9244235e4cca",
  nome: "Consultas operacionais",
  tipo: "LINKS_FORMULARIOS",
  ativo: false,
  versao: 1,
  versaoAcessos: 1,
  imagem: null,
  descricaoCurta: null,
  descricaoCompleta: null,
  responsavelId: null,
  responsavelEmail: null,
  responsavel: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  locais: [],
  itens: [],
  _count: { perfis: 0 },
} satisfies PortalDetalhe;

afterEach(() => {
  act(() => toast.dismiss());
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

it("confirma a criação por toast mesmo ao navegar para a lista restrita", async () => {
  const usuario = userEvent.setup();
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(Response.json(portal, { status: 201 })),
  );
  const { rerender } = render(
    <>
      <PortalEditor podeConsultar={false} />
      <Toaster />
    </>,
  );
  await usuario.type(
    screen.getByRole("textbox", { name: "Nome do portal" }),
    portal.nome,
  );
  await usuario.click(screen.getByRole("button", { name: "Salvar portal" }));
  expect(push).toHaveBeenCalledWith("/gti/portais");
  rerender(
    <>
      <h1>Gestão de portais</h1>
      <Toaster />
    </>,
  );
  expect(await screen.findByText("Portal criado como rascunho.")).toBeVisible();
});

it("mantém a edição após uma falha de publicação e anuncia o sucesso de uma nova confirmação", async () => {
  const usuario = userEvent.setup();
  const requisicao = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json(
        { mensagem: "Informe a descrição curta." },
        { status: 400 },
      ),
    )
    .mockResolvedValueOnce(
      Response.json({ id: portal.id, ativo: true, versao: 2 }),
    );
  vi.stubGlobal("fetch", requisicao);
  render(
    <>
      <PortalEditor portal={portal} podeAlterarStatus />
      <Toaster />
    </>,
  );
  const nome = screen.getByRole("textbox", { name: "Nome do portal" });
  await usuario.type(nome, " local");
  const abrir = screen.getByRole("button", { name: "Ativar portal" });
  await usuario.click(abrir);
  let dialogo = await screen.findByRole("dialog", { name: "Ativar portal" });
  await waitFor(() =>
    expect(
      within(dialogo).getByRole("button", { name: "Cancelar" }),
    ).toHaveFocus(),
  );
  await usuario.keyboard("{Escape}");
  await waitFor(() => expect(abrir).toHaveFocus());
  expect(requisicao).not.toHaveBeenCalled();

  await usuario.click(abrir);
  dialogo = await screen.findByRole("dialog", { name: "Ativar portal" });
  await usuario.click(
    within(dialogo).getByRole("button", { name: "Ativar portal" }),
  );
  const erro = await screen.findByRole("alert");
  expect(erro).toHaveTextContent("Informe a descrição curta.");
  expect(erro).toHaveFocus();
  expect(nome).toHaveValue(`${portal.nome} local`);
  expect(refresh).not.toHaveBeenCalled();

  await usuario.click(abrir);
  dialogo = await screen.findByRole("dialog", { name: "Ativar portal" });
  await usuario.click(
    within(dialogo).getByRole("button", { name: "Ativar portal" }),
  );
  expect(await screen.findByText("Portal ativado.")).toBeVisible();
  expect(refresh).toHaveBeenCalledOnce();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

it("envia o e-mail avulso sem ID de usuário ao criar o portal", async () => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  const requisicao = vi.fn(async (_url: string, options?: RequestInit) =>
    options?.method === "POST"
      ? Response.json(portal, { status: 201 })
      : Response.json([]),
  );
  vi.stubGlobal("fetch", requisicao);
  const usuario = userEvent.setup();
  render(<PortalEditor podeConsultar={false} />);
  await usuario.type(
    screen.getByRole("textbox", { name: "Nome do portal" }),
    portal.nome,
  );
  await usuario.click(screen.getByRole("combobox", { name: "Responsável" }));
  await usuario.click(screen.getByRole("option", { name: "Não consta" }));
  await usuario.type(
    screen.getByRole("textbox", { name: /e-mail do responsável/i }),
    "contato@example.test",
  );
  await usuario.click(screen.getByRole("button", { name: "Salvar portal" }));
  const gravacao = requisicao.mock.calls.find(
    ([, options]) => options?.method === "POST",
  );
  expect(JSON.parse(String(gravacao?.[1]?.body))).toMatchObject({
    responsavelId: null,
    responsavelEmail: "contato@example.test",
  });
});

it("marca os campos obrigatórios para salvar e para publicar", async () => {
  const usuario = userEvent.setup();
  render(<PortalEditor />);

  const nome = screen.getByRole("textbox", { name: "Nome do portal" });
  expect(nome).toBeRequired();
  expect(nome.closest("label")).toHaveTextContent("Nome do portal *");
  expect(
    screen.getByRole("combobox", { name: "Tipo de portal" }),
  ).toBeRequired();
  const descricao = screen.getByRole("textbox", { name: /Descrição curta/ });
  expect(descricao).not.toBeRequired();
  expect(descricao.closest("label")).toHaveTextContent(
    "Descrição curta * para publicar",
  );
  expect(
    screen.getByRole("group", { name: /Locais de exibição/ }),
  ).toHaveAccessibleName("Locais de exibição para publicar");
  expect(
    screen.getByRole("combobox", { name: "Responsável" }),
  ).not.toBeRequired();

  await usuario.click(screen.getByRole("button", { name: "Adicionar item" }));
  for (const name of ["Nome do item", "Endereço de acesso"]) {
    const campo = screen.getByRole("textbox", { name });
    expect(campo).toBeRequired();
    expect(campo.closest("label")).toHaveTextContent(`${name} *`);
  }
});
