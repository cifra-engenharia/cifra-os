import { describe, expect, it, vi } from "vitest";

vi.mock("@/modules/auth/authorization/authorization.server", () => ({
  requirePermission: vi.fn(),
}));

import * as cargoActions from "./cargos.actions";
import { executeCargoMutation } from "./cargos.actions";
import { CARGO_PERMISSIONS } from "./cargos.permissions";

describe("actions de cargos", () => {
  it("exporta somente funções no módulo use server", () => {
    expect(
      Object.values(cargoActions).every((value) => typeof value === "function"),
    ).toBe(true);
  });

  it.each([
    ["CRIAR", CARGO_PERMISSIONS.criar],
    ["EDITAR", CARGO_PERMISSIONS.editar],
    ["INATIVAR", CARGO_PERMISSIONS.inativar],
    ["REATIVAR", CARGO_PERMISSIONS.reativar],
  ] as const)(
    "exige a permissão catalogada para %s",
    async (mutation, permission) => {
      const authorize = vi.fn().mockResolvedValue({ usuarioId: "usuario-1" });
      const execute = vi.fn().mockResolvedValue(undefined);

      const result = await executeCargoMutation(
        mutation,
        {},
        {
          authorize,
          execute,
          requestIdFactory: () => "request-1",
        },
      );

      expect(authorize).toHaveBeenCalledWith(permission);
      expect(execute).toHaveBeenCalledWith(
        mutation,
        {},
        {
          usuarioId: "usuario-1",
          requestId: "request-1",
        },
      );
      expect(result.status).toBe("SUCESSO");
    },
  );

  it("aceita o Admin liberado pelo helper central", async () => {
    const execute = vi.fn().mockResolvedValue(undefined);
    const result = await executeCargoMutation(
      "CRIAR",
      {},
      {
        authorize: vi.fn().mockResolvedValue({ usuarioId: "admin" }),
        execute,
        requestIdFactory: () => "request-admin",
      },
    );

    expect(result.status).toBe("SUCESSO");
    expect(execute).toHaveBeenCalledOnce();
  });

  it("bloqueia quem não tem permissão com mensagem genérica", async () => {
    const sensitiveDetail = "perfil-interno-123";
    const result = await executeCargoMutation(
      "CRIAR",
      {},
      {
        authorize: vi.fn().mockRejectedValue(new Error(sensitiveDetail)),
        execute: vi.fn(),
        requestIdFactory: () => "request-1",
      },
    );

    expect(result).toEqual({
      status: "ERRO",
      mensagem: "Não foi possível concluir a operação.",
    });
    expect(JSON.stringify(result)).not.toContain(sensitiveDetail);
  });
});
