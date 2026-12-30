import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { UsuarioPerfisEditor } from "./usuario-perfis-editor";

function setup(status = "ATIVO", tipoUsuario = "REGULAR", impacto = {}) {
  const usuario = {
    id: "u",
    email: "u@example.test",
    status,
    tipoUsuario,
    versao: 3,
    perfilIds: ["p"],
  };
  const request = vi.fn(async (_path: string, method = "GET") =>
    method === "GET"
      ? {
          usuario,
          catalogo: [
            { id: "p", nome: "Operador", ativo: true },
            { id: "r", nome: "GTI", ativo: true },
            { id: "q", nome: "Legado", ativo: false },
          ],
        }
      : {
          usuario,
          perfilIds: [],
          statusDepois: "AGUARDANDO_ACESSO",
          adicionados: [],
          removidos: ["Operador"],
          concedidas: [],
          perdidas: ["rh.cargos.visualizar"],
          impacto: "digest",
          ...impacto,
        },
  );
  const onClose = vi.fn(),
    onSaved = vi.fn();
  render(
    <UsuarioPerfisEditor
      id="u"
      request={request}
      onClose={onClose}
      onSaved={onSaved}
    />,
  );
  return { request, onClose, onSaved, user: userEvent.setup() };
}
afterEach(cleanup);
describe("editor de perfis do usuário", () => {
  it("revisa a adição por área e alterna os códigos sem enviar a alteração", async () => {
    const { user, request } = setup("ATIVO", "REGULAR", {
      statusDepois: "ATIVO",
      adicionados: ["GTI"],
      removidos: [],
      concedidas: ["admin.usuarios.criar", "portais.acessos.gerenciar"],
      perdidas: [],
    });
    await user.click(await screen.findByRole("checkbox", { name: "GTI" }));
    await user.click(
      screen.getByRole("button", { name: "Conferir alteração" }),
    );
    expect(
      await screen.findByRole("dialog", { name: "Adicionar perfil GTI" }),
    ).toBeVisible();
    expect(screen.getByText("2 permissões")).toBeVisible();
    await user.click(screen.getByRole("button", { name: /Portais/ }));
    expect(screen.getByText("Gerenciar acessos aos portais")).toBeVisible();
    expect(screen.queryByText("portais.acessos.gerenciar")).toBeNull();
    await user.click(screen.getByRole("checkbox", { name: "Mostrar códigos" }));
    expect(screen.getByText("portais.acessos.gerenciar")).toBeVisible();
    expect(
      screen.getByRole("button", { name: "Confirmar adição" }),
    ).toBeEnabled();
    expect(request).toHaveBeenCalledTimes(2);
  });
  it("distingue ganhos e perdas na mesma área ao trocar perfis", async () => {
    const { user } = setup("ATIVO", "REGULAR", {
      statusDepois: "ATIVO",
      adicionados: ["GTI"],
      concedidas: ["rh.cargos.criar"],
    });
    await user.click(await screen.findByRole("checkbox", { name: "Operador" }));
    await user.click(screen.getByRole("checkbox", { name: "GTI" }));
    await user.click(screen.getByText("Conferir alteração"));
    expect(await screen.findByText("Adicionar: GTI")).toBeVisible();
    expect(screen.getByText("Remover: Operador")).toBeVisible();
    expect(screen.getByText("Criar cargos").closest("li")).toHaveTextContent(
      "Concedida",
    );
    expect(
      screen.getByText("Visualizar cargos").closest("li"),
    ).toHaveTextContent("Perdida");
    await user.click(screen.getByText("Voltar à seleção"));
    expect(screen.getByRole("checkbox", { name: "GTI" })).toBeChecked();
    expect(
      screen.getByRole("checkbox", { name: "Operador" }),
    ).not.toBeChecked();
  });
  it("cancelar remoção do último perfil não grava", async () => {
    const { request, onClose, user } = setup();
    await user.click(
      await screen.findByRole("checkbox", { name: /^Operador/ }),
    );
    await user.click(
      screen.getByRole("button", { name: "Conferir alteração" }),
    );
    expect(await screen.findByText(/ficará sem acesso ao ERP/)).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(onClose).toHaveBeenCalled();
    expect(request.mock.calls.some(([, method]) => method === "PATCH")).toBe(
      false,
    );
  });
  it("exige conferência antes de salvar e envia a versão confirmada", async () => {
    const { request, onSaved, user } = setup();
    await user.click(
      await screen.findByRole("checkbox", { name: /^Operador/ }),
    );
    await user.click(
      screen.getByRole("button", { name: "Conferir alteração" }),
    );
    await user.click(
      await screen.findByRole("button", { name: "Confirmar remoção" }),
    );
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(request).toHaveBeenCalledWith("/u/perfis", "PATCH", {
      versao: 3,
      perfilIds: [],
      confirmado: true,
      impacto: "digest",
    });
  });
  it("conflito descarta prévia e permite recarregar", async () => {
    const { request, user } = setup();
    await user.click(
      await screen.findByRole("checkbox", { name: /^Operador/ }),
    );
    await user.click(
      screen.getByRole("button", { name: "Conferir alteração" }),
    );
    await screen.findByRole("button", { name: "Confirmar remoção" });
    request.mockRejectedValueOnce(new Error("O impacto mudou."));
    await user.click(screen.getByRole("button", { name: "Confirmar remoção" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "O impacto mudou.",
    );
    expect(
      screen.queryByRole("button", { name: "Confirmar remoção" }),
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Recarregar perfis" }));
    expect(
      await screen.findByRole("checkbox", { name: /^Operador/ }),
    ).toBeChecked();
  });
  it("inativo permite remoção mas impede novas atribuições", async () => {
    setup("INATIVO");
    expect(
      await screen.findByRole("checkbox", { name: /^Operador/ }),
    ).toBeEnabled();
    expect(screen.getByRole("checkbox", { name: /^Legado/ })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    expect(screen.getByText(/Não é permitido adicionar perfis/)).toBeVisible();
  });
  it("explica que Admin tem acesso independente de perfis", async () => {
    setup("ATIVO", "ADMIN");
    expect(
      await screen.findByText(/Admin mantém acesso independente/),
    ).toBeVisible();
  });
});
