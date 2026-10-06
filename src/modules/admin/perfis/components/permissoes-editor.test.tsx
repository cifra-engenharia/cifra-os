import { render, screen, waitFor, cleanup } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PermissoesEditor } from "./permissoes-editor";
const codigo = "admin.perfis.visualizar";
const perfil = { id: "perfil", nome: "Operador", ativo: true, versao: 1 };
function setup(usuarios: unknown[] = []) {
  const request = vi.fn(async (_path: string, method = "GET") =>
    method === "GET"
      ? {
          perfil,
          catalogo: [{ id: "p", codigo, descricao: "Visualizar perfis" }],
          codigos: [codigo],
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
    expect(screen.getByRole("group", { name: "Perfis" })).toBeVisible();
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
