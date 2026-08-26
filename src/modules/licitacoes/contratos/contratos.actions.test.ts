import { describe, expect, it, vi } from "vitest";

vi.mock("@/modules/auth/authorization/authorization.server", () => ({
  requireAllPermissions: vi.fn(),
}));

import * as actions from "./contratos.actions";
import { executeContratoCreate } from "./contratos.actions";
import { executeContratoUpdate } from "./contratos.actions";
import { CONTRATO_PERMISSIONS } from "./contratos.permissions";

describe("action de criação de Contrato", () => {
  it("exporta somente funções no módulo use server", () => {
    expect(
      Object.values(actions).every((value) => typeof value === "function"),
    ).toBe(true);
  });

  it("exige conjuntamente as permissões de criar e editar valores", async () => {
    const authorize = vi.fn().mockResolvedValue({ usuarioId: "usuario-1" });
    const execute = vi.fn().mockResolvedValue({ id: "contrato-1" });
    const result = await executeContratoCreate(
      {},
      {
        authorize,
        execute,
        requestIdFactory: () => "request-1",
      },
    );

    expect(authorize).toHaveBeenCalledWith([
      CONTRATO_PERMISSIONS.criar,
      CONTRATO_PERMISSIONS.editarValor,
    ]);
    expect(execute).toHaveBeenCalledWith(
      {},
      {
        usuarioId: "usuario-1",
        requestId: "request-1",
      },
    );
    expect(result).toEqual({
      status: "SUCESSO",
      mensagem: "Contrato criado com sucesso.",
      contratoId: "contrato-1",
    });
  });

  it("não executa quando qualquer permissão estiver ausente", async () => {
    const execute = vi.fn();
    const result = await executeContratoCreate(
      {},
      {
        authorize: vi.fn().mockRejectedValue(new Error("interno")),
        execute,
        requestIdFactory: () => "request-1",
      },
    );

    expect(execute).not.toHaveBeenCalled();
    expect(result).toEqual({
      status: "ERRO",
      mensagem: "Não foi possível criar o contrato.",
    });
  });
});

describe("action de edição de Contrato", () => {
  it("exige apenas editar para payload não financeiro", async () => {
    const authorize = vi.fn().mockResolvedValue({ usuarioId: "usuario-1" });
    await executeContratoUpdate(
      { nomeFantasia: "Novo" },
      {
        authorize,
        execute: vi.fn().mockResolvedValue({ id: "contrato-1" }),
        requestIdFactory: () => "request-1",
      },
    );
    expect(authorize).toHaveBeenCalledWith([CONTRATO_PERMISSIONS.editar]);
  });
  it("exige editar e editar_valor quando o payload contém campo financeiro", async () => {
    const authorize = vi.fn().mockResolvedValue({ usuarioId: "usuario-1" });
    await executeContratoUpdate(
      { valorContratual: "10" },
      {
        authorize,
        execute: vi.fn().mockResolvedValue({ id: "contrato-1" }),
        requestIdFactory: () => "request-1",
      },
    );
    expect(authorize).toHaveBeenCalledWith([
      CONTRATO_PERMISSIONS.editar,
      CONTRATO_PERMISSIONS.editarValor,
    ]);
  });
});
