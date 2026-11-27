import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SelecaoAcessos } from "../portal-acessos.repository";
import { PortalAcessosEditor } from "./portal-acessos-editor";

const { refresh, sucesso } = vi.hoisted(() => ({
  refresh: vi.fn(),
  sucesso: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("@/components/ui/toast", () => ({ toast: { success: sucesso } }));

const selecao: SelecaoAcessos = {
  eixo: "portal",
  alvo: {
    id: "portal",
    nome: "Painel de operações",
    ativo: true,
    versao: 3,
    locais: [{ uf: "PE", area: "OPERACIONAL" }],
  },
  versao: 1,
  opcoes: [{ id: "perfil", nome: "Operador", ativo: false, vinculado: true }],
};

const url = "/api/gti/portais/portal/perfis";

beforeEach(() => vi.clearAllMocks());
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function revisarRevogacao() {
  const user = userEvent.setup();
  render(<PortalAcessosEditor inicial={{ selecao, podeEditar: true }} />);
  const opcao = screen.getByRole("checkbox", { name: "Operador" });
  expect(opcao).toHaveAccessibleDescription("Inativo");
  await user.click(opcao);
  await user.click(screen.getByRole("button", { name: "Revisar alterações" }));
  expect(screen.getByText("Revogar acesso")).toBeVisible();
  expect(screen.getAllByText("Pernambuco · Operacional")).toHaveLength(2);
  return user;
}

describe("feedback do editor de acessos", () => {
  it("move portais entre colunas e confirma mudanças ocultas pela busca", async () => {
    const porPerfil: SelecaoAcessos = {
      eixo: "perfil",
      alvo: { id: "operador", nome: "Operador", ativo: true },
      versao: 4,
      opcoes: [
        { ...selecao.alvo, id: "painel", vinculado: true },
        {
          ...selecao.alvo,
          id: "formularios",
          nome: "Formulários",
          ativo: false,
          vinculado: false,
        },
      ],
    };
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ versao: 5 }))
      .mockResolvedValueOnce(
        Response.json({
          selecao: {
            ...porPerfil,
            versao: 5,
            opcoes: porPerfil.opcoes.map((opcao) => ({
              ...opcao,
              vinculado: !opcao.vinculado,
            })),
          },
          podeEditar: true,
        }),
      );
    vi.stubGlobal("fetch", fetch);
    const user = userEvent.setup();
    render(
      <PortalAcessosEditor
        inicial={{ selecao: porPerfil, podeEditar: true }}
      />,
    );

    const semVinculo = within(
      screen.getByRole("region", { name: "Sem vínculo" }),
    );
    const comAcesso = within(
      screen.getByRole("region", { name: "Acesso proposto" }),
    );
    const busca = screen.getByRole("searchbox", { name: "Buscar portal" });

    await user.click(busca);
    await user.tab();
    expect(
      semVinculo.getByRole("checkbox", { name: "Formulários" }),
    ).toHaveFocus();
    await user.keyboard(" ");
    const formulario = comAcesso.getByRole("checkbox", { name: "Formulários" });
    expect(formulario).toHaveFocus();
    expect(formulario).toBeChecked();
    expect(formulario).toHaveAccessibleDescription("Inativo A conceder");
    await user.click(
      comAcesso.getByRole("checkbox", { name: "Painel de operações" }),
    );
    expect(
      semVinculo.getByRole("checkbox", { name: "Painel de operações" }),
    ).toHaveAccessibleDescription("Ativo A revogar");

    await user.type(busca, "formularios{Enter}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("checkbox", { name: "Painel de operações" }),
    ).not.toBeInTheDocument();
    expect(screen.getByText("2 alterações pendentes")).toBeVisible();
    await user.click(
      screen.getByRole("button", { name: "Revisar alterações" }),
    );
    const dialogo = within(screen.getByRole("dialog"));
    expect(dialogo.getByText("Conceder acesso")).toBeVisible();
    expect(dialogo.getByText("Revogar acesso")).toBeVisible();
    expect(dialogo.getByText("Painel de operações")).toBeVisible();
    expect(dialogo.getAllByText("Pernambuco · Operacional")).toHaveLength(2);
    expect(fetch).not.toHaveBeenCalled();

    await user.click(
      dialogo.getByRole("button", { name: "Salvar alterações" }),
    );
    expect(fetch).toHaveBeenCalledWith(
      "/api/gti/perfis/operador/portais",
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({
          versao: 4,
          adicionar: ["formularios"],
          remover: ["painel"],
          portais: [
            { id: "painel", versao: 3 },
            { id: "formularios", versao: 3 },
          ],
        }),
      }),
    );
    await waitFor(() => expect(sucesso).toHaveBeenCalledOnce());
    expect(screen.getByText("0 alterações pendentes")).toBeVisible();
  });

  it("salva a revisão conferida e mostra o sucesso em um toast", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ versao: 2 }))
      .mockResolvedValueOnce(
        Response.json({
          selecao: { ...selecao, versao: 2, opcoes: [] },
          podeEditar: true,
        }),
      );
    vi.stubGlobal("fetch", fetch);
    const user = await revisarRevogacao();
    expect(fetch).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Salvar alterações" }));
    expect(fetch).toHaveBeenCalledWith(
      url,
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({
          versao: 1,
          adicionar: [],
          remover: ["perfil"],
          portais: [{ id: "portal", versao: 3 }],
        }),
      }),
    );
    await waitFor(() =>
      expect(sucesso).toHaveBeenCalledExactlyOnceWith(
        "Alterações de acesso salvas.",
      ),
    );
    expect(refresh).toHaveBeenCalledOnce();
    expect(
      await screen.findByText("Nenhum perfil disponível para vincular."),
    ).toBeVisible();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("mantém a seleção no conflito e só a descarta depois de recarregar", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(
        Response.json({ mensagem: "Os acessos mudaram." }, { status: 409 }),
      )
      .mockResolvedValueOnce(
        Response.json({
          selecao: { ...selecao, versao: 2 },
          podeEditar: true,
        }),
      );
    vi.stubGlobal("fetch", fetch);
    const user = await revisarRevogacao();
    await user.click(screen.getByRole("button", { name: "Salvar alterações" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Os acessos mudaram.",
    );
    expect(
      screen.getByRole("checkbox", { name: "Operador" }),
    ).not.toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Operador" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    expect(sucesso).not.toHaveBeenCalled();
    await user.click(
      screen.getByRole("button", { name: "Recarregar e descartar seleção" }),
    );
    expect(screen.getByRole("checkbox", { name: "Operador" })).toBeChecked();
    expect(sucesso).toHaveBeenCalledExactlyOnceWith("Acessos atualizados.");
    expect(refresh).not.toHaveBeenCalled();
  });

  it("diferencia uma consulta sem vínculo e oculta ações de edição", () => {
    render(
      <PortalAcessosEditor
        inicial={{ selecao: { ...selecao, opcoes: [] }, podeEditar: false }}
      />,
    );
    expect(
      screen.getByText("Nenhum perfil possui acesso a este portal."),
    ).toBeVisible();
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Revisar alterações" }),
    ).not.toBeInTheDocument();
  });
});
