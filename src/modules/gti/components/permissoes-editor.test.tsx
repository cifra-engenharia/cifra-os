import {
  render,
  screen,
  waitFor,
  cleanup,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PermissoesEditor } from "./permissoes-editor";
const codigo = "admin.perfis.visualizar";
const perfil = { id: "perfil", nome: "Operador", ativo: true, versao: 1 };
function setup(
  usuarios: unknown[] = [],
  catalogo = [{ id: "p", codigo, descricao: "Visualizar perfis" }],
  codigos = [codigo],
) {
  const request = vi.fn(async (_path: string, method = "GET") =>
    method === "GET"
      ? {
          perfil,
          catalogo,
          codigos,
        }
      : {
          perfil,
          adicionadas: [],
          removidas: [codigo],
          codigos: [],
          impacto: "digest",
          usuarios,
        },
  );
  const close = vi.fn(),
    saved = vi.fn();
  render(
    <PermissoesEditor
      perfil={perfil}
      request={request}
      onClose={close}
      onSaved={saved}
    />,
  );
  return { request, close, saved };
}
afterEach(cleanup);
describe("editor de permissões", () => {
  it("conflito elimina a confirmação antiga e permite recarregar", async () => {
    const { request, saved } = setup();
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole("checkbox", { name: /Visualizar perfis/ }),
    );
    await user.click(screen.getByRole("button", { name: "Conferir impacto" }));
    await screen.findByRole("button", { name: "Confirmar permissões" });
    request.mockRejectedValueOnce(
      new Error("O perfil foi alterado. Atualize os dados."),
    );
    await user.click(
      screen.getByRole("button", { name: "Confirmar permissões" }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "O perfil foi alterado",
    );
    expect(saved).not.toHaveBeenCalled();
    expect(
      screen.queryByRole("button", { name: "Confirmar permissões" }),
    ).not.toBeInTheDocument();
    await user.click(
      screen.getByRole("button", { name: "Recarregar permissões" }),
    );
    expect(
      await screen.findByRole("checkbox", { name: /Visualizar perfis/ }),
    ).toBeChecked();
    expect(
      screen.getByRole("button", { name: "Conferir impacto" }),
    ).toBeDisabled();
  });
  it("agrupa o catálogo e mostra remoção sem usuários antes de confirmar", async () => {
    const { request, saved } = setup();
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole("checkbox", { name: /Visualizar perfis/ }),
    );
    expect(
      screen.getByRole("group", { name: "Perfis e Permissões" }),
    ).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Conferir impacto" }));
    expect(
      await screen.findByText("Não há usuários associados a este perfil."),
    ).toBeVisible();
    expect(screen.getByText("Remover: " + codigo)).toBeVisible();
    expect(request.mock.calls.some(([, method]) => method === "PATCH")).toBe(
      false,
    );
    await user.click(
      screen.getByRole("button", { name: "Confirmar permissões" }),
    );
    await waitFor(() => expect(saved).toHaveBeenCalled());
    expect(request).toHaveBeenCalledWith("/perfil/permissoes", "PATCH", {
      codigos: [],
      versao: 1,
      confirmado: true,
      impacto: "digest",
    });
  });
  it("exibe perda e sobreposição, cancelar não grava", async () => {
    const { request, close } = setup([
      {
        id: "u",
        email: "u@example.test",
        status: "ATIVO",
        tipoUsuario: "REGULAR",
        concedidas: [],
        perdidas: [codigo],
        mantidasPorOutroPerfil: ["rh.cargos.visualizar"],
      },
    ]);
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole("checkbox", { name: /Visualizar perfis/ }),
    );
    await user.click(screen.getByRole("button", { name: "Conferir impacto" }));
    expect(await screen.findByText("u@example.test")).toBeVisible();
    expect(screen.getByText("Perderá: " + codigo)).toBeVisible();
    expect(
      screen.getByText("Mantidas por outro perfil: rh.cargos.visualizar"),
    ).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(close).toHaveBeenCalled();
    expect(request.mock.calls.some(([, method]) => method === "PATCH")).toBe(
      false,
    );
  });
});

it("organiza os códigos nas áreas da interface, incluindo as auditorias legadas", async () => {
  const itens = [
    ["portais.administracao.visualizar", "Consultar portais"],
    [codigo, "Visualizar perfis"],
    ["admin.usuarios.visualizar", "Visualizar usuários"],
    ["admin.usuarios.redefinir_senha_admin", "Recuperar senha do Admin"],
    ["auditoria.visualizar_licitacoes", "Auditoria de Licitações"],
    ["auditoria.visualizar_rh", "Auditoria de RH"],
  ].map(([codigo, descricao]) => ({ id: codigo, codigo, descricao }));
  setup([], itens);

  const gti = within(await screen.findByRole("region", { name: "GTI" }));
  for (const [name, permissao] of [
    ["Portais", "Consultar portais"],
    ["Perfis e Permissões", "Visualizar perfis"],
    ["Usuários", "Visualizar usuários"],
  ]) {
    expect(
      within(gti.getByRole("group", { name })).getByRole("checkbox", {
        name: new RegExp(permissao),
      }),
    ).toBeVisible();
  }
  for (const [modulo, funcionalidade, permissao] of [
    ["Licitações", "Auditoria", "Auditoria de Licitações"],
    ["RH/DP", "Auditoria", "Auditoria de RH"],
    ["Administração", "Recuperar Admin", "Recuperar senha do Admin"],
  ]) {
    const regiao = within(screen.getByRole("region", { name: modulo }));
    expect(
      within(regiao.getByRole("group", { name: funcionalidade })).getByRole(
        "checkbox",
        { name: new RegExp(permissao) },
      ),
    ).toBeVisible();
  }
});

it("alterna as permissões de um módulo, preserva as demais e envia a seleção para a prévia", async () => {
  const portal = "portais.acessos.gerenciar";
  const acessoRH = "rh.cargos.visualizar";
  const itens = [
    [codigo, "Visualizar perfis"],
    [portal, "Gerenciar acessos aos portais"],
    [acessoRH, "Visualizar cargos"],
  ].map(([codigo, descricao]) => ({ id: codigo, codigo, descricao }));
  const { request } = setup([], itens, [codigo, acessoRH]);
  const user = userEvent.setup();
  const gti = within(await screen.findByRole("region", { name: "GTI" }));
  const rh = within(screen.getByRole("region", { name: "RH/DP" }));
  const toggle = gti.getByRole("switch", {
    name: /todas as permissões de GTI/i,
  });
  const perfis = gti.getByRole("checkbox", { name: /visualizar perfis/i });
  const portais = gti.getByRole("checkbox", { name: /gerenciar acessos/i });

  expect(toggle).not.toBeChecked();
  expect(toggle).toHaveAccessibleDescription("1 de 2 selecionadas");
  toggle.focus();
  await user.keyboard(" ");
  expect(toggle).toBeChecked();
  expect(perfis).toBeChecked();
  expect(portais).toBeChecked();
  expect(request).toHaveBeenCalledTimes(1);

  await user.click(portais);
  expect(toggle).not.toBeChecked();
  await user.click(toggle);
  expect(toggle).toBeChecked();
  await user.keyboard(" ");
  expect(toggle).not.toBeChecked();
  expect(perfis).not.toBeChecked();
  expect(portais).not.toBeChecked();
  expect(
    rh.getByRole("checkbox", { name: /visualizar cargos/i }),
  ).toBeChecked();

  await user.click(screen.getByRole("button", { name: "Conferir impacto" }));
  await screen.findByRole("button", { name: "Confirmar permissões" });
  expect(request).toHaveBeenCalledWith("/perfil/permissoes/impacto", "POST", {
    codigos: [acessoRH],
    versao: 1,
  });
  expect(request.mock.calls.some(([, method]) => method === "PATCH")).toBe(
    false,
  );
});
