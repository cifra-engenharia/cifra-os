import { expect, it, vi } from "vitest";
const auth = vi.hoisted(() => vi.fn());
vi.mock("@/core/database/prisma", () => ({ prisma: {} }));
vi.mock("@/modules/auth/authorization/authorization.server", () => ({
  requireAllPermissions: auth,
}));
import { authorizeReenvios } from "./reenvios.runtime";
import { AuthorizationService } from "@/modules/auth/authorization/authorization.service";
it("exige tanto entrada no módulo quanto permissão específica", async () => {
  auth.mockResolvedValue({ usuarioId: "executor" });
  await expect(authorizeReenvios()).resolves.toEqual({ usuarioId: "executor" });
  expect(auth).toHaveBeenCalledWith([
    "admin.dashboard.visualizar",
    "admin.notificacoes.reenviar",
  ]);
});
it.each([
  ["ADMIN", [], true],
  [
    "REGULAR",
    ["admin.dashboard.visualizar", "admin.notificacoes.reenviar"],
    true,
  ],
  ["REGULAR", ["admin.dashboard.visualizar"], false],
  ["REGULAR", ["admin.notificacoes.reenviar"], false],
  ["REGULAR", [], false],
] as const)(
  "autoriza %s com %j: %s",
  async (tipoUsuario, permissions, allowed) => {
    const authorization = new AuthorizationService(
      {
        execute: async () => ({
          status: "AUTORIZADO",
          usuarioId: "executor",
          tipoUsuario,
          identificacao: "sintetico",
        }),
      },
      { findEffectivePermissionCodes: async () => [...permissions] },
    );
    auth.mockImplementation((codes: string[]) =>
      authorization.requireAllPermissions(codes),
    );
    if (allowed)
      await expect(authorizeReenvios()).resolves.toMatchObject({
        usuarioId: "executor",
      });
    else
      await expect(authorizeReenvios()).rejects.toMatchObject({
        code: "ACCESS_DENIED",
      });
  },
);
