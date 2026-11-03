import { randomUUID } from "node:crypto";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import RecuperarAdminPage from "./page";
const mocks = vi.hoisted(() => ({ authorize: vi.fn(), current: vi.fn() }));
vi.mock("@/modules/auth/authorization/authorization.server", () => ({
  requirePermission: mocks.authorize,
}));
vi.mock("@/modules/admin/recuperacao-admin/runtime", () => ({
  createAdminRecoveryRuntime: () => ({ current: mocks.current }),
}));
vi.mock(
  "@/modules/admin/recuperacao-admin/components/recuperar-admin-form",
  () => ({ RecuperarAdminForm: () => <p>Formulário de recuperação</p> }),
);
afterEach(cleanup);
beforeEach(() => {
  vi.resetAllMocks();
  mocks.authorize.mockResolvedValue({ tipoUsuario: "REGULAR" });
  mocks.current.mockResolvedValue({ id: randomUUID() });
});
describe("rota exclusiva da recuperação", () => {
  it("admite o responsável sem exigir dashboard ou visualização de usuários", async () => {
    render(await RecuperarAdminPage());
    expect(screen.getByText("Formulário de recuperação")).toBeInTheDocument();
    expect(mocks.authorize).toHaveBeenCalledExactlyOnceWith(
      "admin.usuarios.redefinir_senha_admin",
    );
  });
  it.each(["ADMIN", "NEGADO"])(
    "nega %s antes de consultar o alvo",
    async (type) => {
      if (type === "ADMIN")
        mocks.authorize.mockResolvedValue({ tipoUsuario: type });
      else mocks.authorize.mockRejectedValue(new Error("NEGADO"));
      await expect(RecuperarAdminPage()).rejects.toThrow();
      expect(mocks.current).not.toHaveBeenCalled();
    },
  );
  it("não oferece emissão se o Admin estiver indisponível", async () => {
    mocks.current.mockResolvedValue(null);
    render(await RecuperarAdminPage());
    expect(screen.getByRole("alert")).toHaveTextContent(
      /Não há uma conta Admin disponível/,
    );
    expect(
      screen.queryByText("Formulário de recuperação"),
    ).not.toBeInTheDocument();
  });
});
