import { describe, expect, it, vi } from "vitest";

const runtime = vi.hoisted(() => ({ create: vi.fn(), update: vi.fn() }));
vi.mock("./runtime", () => ({
  createContratoRuntime: () => ({ contratos: runtime }),
}));

vi.mock("@/modules/auth/authorization/authorization.server", () => ({
  requireAllPermissions: vi.fn(),
}));

import * as actions from "./contratos.actions";
import { executeContratoCreate } from "./contratos.actions";
import { executeContratoUpdate } from "./contratos.actions";
import { CONTRATO_PERMISSIONS } from "./contratos.permissions";
import { requireAllPermissions } from "@/modules/auth/authorization/authorization.server";
import {
  createContratoSchema,
  updateContratoSchema,
} from "./contratos.schemas";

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
  it("fornece autorização financeira ao service e rejeita quando a remoção a exige", async () => {
    const authorize = vi
      .fn()
      .mockResolvedValueOnce({ usuarioId: "u" })
      .mockRejectedValueOnce(new Error("negado"));
    const persist = vi.fn();
    const result = await executeContratoUpdate(
      { garantias: [] },
      {
        authorize,
        requestIdFactory: () => "r",
        execute: async (_input, context) => {
          await context.authorizeFinancial();
          persist();
          return { id: "id" };
        },
      },
    );
    expect(authorize).toHaveBeenNthCalledWith(1, [CONTRATO_PERMISSIONS.editar]);
    expect(authorize).toHaveBeenNthCalledWith(2, [
      CONTRATO_PERMISSIONS.editar,
      CONTRATO_PERMISSIONS.editarValor,
    ]);
    expect(persist).not.toHaveBeenCalled();
    expect(result.status).toBe("ERRO");
  });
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

describe("FormData com coleção", () => {
  it.each(["criação", "edição"])(
    "contextualiza em português o limite do tipo de garantia na %s",
    async (mode) => {
      vi.mocked(requireAllPermissions).mockResolvedValue({
        usuarioId: "u",
      } as never);
      const schema =
        mode === "criação" ? createContratoSchema : updateContratoSchema;
      const execute = mode === "criação" ? runtime.create : runtime.update;
      execute.mockImplementation(async (input) => {
        schema.parse(input);
        return { id: "ct" };
      });
      const form = new FormData();
      if (mode === "edição") {
        form.set("id", "55555555-5555-4555-8555-555555555555");
        form.set("versao", "1");
      }
      form.set(
        "garantias",
        JSON.stringify([{}, { tpGarantia: "X".repeat(101) }]),
      );
      const action =
        mode === "criação"
          ? actions.createContratoAction
          : actions.updateContratoAction;
      expect(await action({ status: "INICIAL" }, form)).toEqual({
        status: "ERRO",
        garantiaIndex: 1,
        mensagem:
          "Garantia 2: O tipo de garantia deve ter no máximo 100 caracteres.",
      });
    },
  );

  it("transporta todos os itens e seus IDs, inclusive lista vazia", async () => {
    vi.mocked(requireAllPermissions).mockResolvedValue({
      usuarioId: "u",
    } as never);
    runtime.create.mockResolvedValue({ id: "ct" });
    runtime.update.mockResolvedValue({ id: "ct" });
    const items = [
      { tpGarantia: "Seguro" },
      { tpGarantia: "Caução", valorGarantia: "0" },
    ];
    const data = new FormData();
    data.set("garantias", JSON.stringify(items));
    await actions.createContratoAction({ status: "INICIAL" }, data);
    expect(runtime.create).toHaveBeenLastCalledWith(
      { garantias: items },
      expect.any(Object),
    );
    data.set("garantias", "[]");
    await actions.updateContratoAction({ status: "INICIAL" }, data);
    expect(runtime.update).toHaveBeenLastCalledWith(
      { garantias: [] },
      expect.any(Object),
    );
  });
  it("retorna erro contextualizado para item inválido e trata JSON malformado", async () => {
    vi.mocked(requireAllPermissions).mockResolvedValue({
      usuarioId: "u",
    } as never);
    runtime.create.mockImplementation(async (input) => {
      createContratoSchema.parse(input);
      return { id: "ct" };
    });
    const data = new FormData();
    data.set("garantias", JSON.stringify([{}, { valorGarantia: "-1" }]));
    expect(
      await actions.createContratoAction({ status: "INICIAL" }, data),
    ).toMatchObject({
      status: "ERRO",
      garantiaIndex: 1,
      mensagem: expect.stringContaining("Garantia 2"),
    });
    data.set("garantias", "{");
    expect(
      (await actions.createContratoAction({ status: "INICIAL" }, data)).status,
    ).toBe("ERRO");
  });
});
