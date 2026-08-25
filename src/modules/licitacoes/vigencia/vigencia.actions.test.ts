import { describe, expect, it, vi } from "vitest";

vi.mock("@/modules/auth/authorization/authorization.server", () => ({
  requirePermission: vi.fn(),
}));

import * as vigenciaActions from "./vigencia.actions";
import { executeVigenciaMutation } from "./vigencia.actions";
import { VIGENCIA_PERMISSIONS } from "./vigencia.permissions";

describe("actions de configuração de vigência", () => {
  it("mantém o módulo use server exportando somente funções", () => {
    expect(
      Object.values(vigenciaActions).every(
        (value) => typeof value === "function",
      ),
    ).toBe(true);
  });

  it.each(["CRIAR", "EDITAR", "INATIVAR", "REORDENAR"] as const)(
    "exige a mesma permissão de edição para %s",
    async (mutation) => {
      const authorize = vi.fn().mockResolvedValue({ usuarioId: "usuario-1" });
      const execute = vi.fn();

      const result = await executeVigenciaMutation(
        mutation,
        {},
        {
          authorize,
          execute,
          requestIdFactory: () => "request-1",
        },
      );

      expect(authorize).toHaveBeenCalledWith(VIGENCIA_PERMISSIONS.editar);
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

  it("não expõe detalhes internos de falhas inesperadas", async () => {
    const result = await executeVigenciaMutation(
      "CRIAR",
      {},
      {
        authorize: vi.fn().mockRejectedValue(new Error("segredo-interno")),
        execute: vi.fn(),
        requestIdFactory: () => "request-1",
      },
    );

    expect(result).toEqual({
      status: "ERRO",
      mensagem: "Não foi possível concluir a operação.",
    });
  });
});
