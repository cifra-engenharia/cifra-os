import { describe, expect, it, vi } from "vitest";

vi.mock("@/modules/auth/authorization/authorization.server", () => ({
  requirePermission: vi.fn(),
}));

import { executeConfiguracaoUpdate } from "./configuracoes.actions";

const input = {
  chave: "admin.teste.limite",
  valor: "4",
  versao: "",
};

describe("action de configurações", () => {
  it("autoriza pela permissão declarada antes de alterar", async () => {
    const authorize = vi.fn().mockResolvedValue({ usuarioId: "usuario-1" });
    const update = vi.fn();

    await expect(
      executeConfiguracaoUpdate(input, {
        findPermission: vi.fn().mockReturnValue("admin.configuracoes.editar"),
        authorize,
        update,
        requestIdFactory: () => "request-1",
      }),
    ).resolves.toEqual({
      status: "SUCESSO",
      mensagem: "Configuração atualizada com sucesso.",
    });

    expect(authorize).toHaveBeenNthCalledWith(
      1,
      "admin.configuracoes.visualizar",
    );
    expect(authorize).toHaveBeenNthCalledWith(2, "admin.configuracoes.editar");
    expect(update).toHaveBeenCalledWith(
      { chave: input.chave, valor: 4, versao: null, confirmada: false },
      { usuarioId: "usuario-1", requestId: "request-1" },
    );
  });

  it("encaminha a confirmação explícita para validação no service", async () => {
    const update = vi.fn();

    await executeConfiguracaoUpdate(
      { ...input, confirmacao: "on" },
      {
        findPermission: vi
          .fn()
          .mockReturnValue("admin.configuracoes.seguranca"),
        authorize: vi.fn().mockResolvedValue({ usuarioId: "usuario-1" }),
        update,
        requestIdFactory: () => "request-1",
      },
    );

    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({ confirmada: true }),
      expect.any(Object),
    );
  });

  it("não altera quando a autorização é negada", async () => {
    const update = vi.fn();
    const authorize = vi
      .fn()
      .mockResolvedValueOnce({ usuarioId: "usuario-1" })
      .mockRejectedValueOnce(new Error("negado"));

    await expect(
      executeConfiguracaoUpdate(input, {
        findPermission: vi.fn().mockReturnValue("admin.configuracoes.editar"),
        authorize,
        update,
        requestIdFactory: () => "request-1",
      }),
    ).resolves.toEqual({
      status: "ERRO",
      mensagem: "Não foi possível concluir a operação.",
    });

    expect(update).not.toHaveBeenCalled();
  });

  it("não revela o catálogo para quem não pode visualizá-lo", async () => {
    const findPermission = vi.fn();

    await expect(
      executeConfiguracaoUpdate(input, {
        findPermission,
        authorize: vi.fn().mockRejectedValue(new Error("negado")),
        update: vi.fn(),
        requestIdFactory: () => "request-1",
      }),
    ).resolves.toEqual({
      status: "ERRO",
      mensagem: "Não foi possível concluir a operação.",
    });

    expect(findPermission).not.toHaveBeenCalled();
  });
});
