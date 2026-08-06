import { describe, expect, it, vi } from "vitest";

vi.mock("@/modules/auth/authorization/authorization.server", () => ({
  requirePermission: vi.fn(),
}));

import { executeFuncionarioMutation } from "./funcionarios.actions";
import { FUNCIONARIO_PERMISSIONS } from "./funcionarios.permissions";

describe("actions de funcionários", () => {
  it.each([
    ["CRIAR", FUNCIONARIO_PERMISSIONS.criar],
    ["EDITAR_PESSOA", FUNCIONARIO_PERMISSIONS.editar],
    ["EDITAR_VINCULO", FUNCIONARIO_PERMISSIONS.editar],
    ["ALTERAR_LOTACAO", FUNCIONARIO_PERMISSIONS.editar],
    ["DESLIGAR", FUNCIONARIO_PERMISSIONS.desligar],
    ["READMITIR", FUNCIONARIO_PERMISSIONS.readmitir],
  ] as const)(
    "exige a permissão catalogada em %s",
    async (mutation, permission) => {
      const authorize = vi.fn().mockResolvedValue({ usuarioId: "admin" });
      const execute = vi.fn().mockResolvedValue(undefined);
      const result = await executeFuncionarioMutation(
        mutation,
        {},
        {
          authorize,
          execute,
          requestIdFactory: () => "request-1",
        },
      );
      expect(authorize).toHaveBeenCalledWith(permission);
      expect(execute).toHaveBeenCalledOnce();
      expect(result.status).toBe("SUCESSO");
    },
  );

  it("sanitiza falhas inesperadas e detalhes de banco", async () => {
    const result = await executeFuncionarioMutation(
      "CRIAR",
      {},
      {
        authorize: vi.fn().mockResolvedValue({ usuarioId: "usuario" }),
        execute: vi
          .fn()
          .mockRejectedValue(
            new Error("Unique constraint funcionarios_cpf_key"),
          ),
        requestIdFactory: () => "request-1",
      },
    );
    expect(result).toEqual({
      status: "ERRO",
      mensagem: "Não foi possível concluir a operação.",
    });
    expect(JSON.stringify(result)).not.toContain("constraint");
  });
});
