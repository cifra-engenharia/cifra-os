import { describe, expect, it, vi } from "vitest";

vi.mock("@/modules/auth/authorization/authorization.server", () => ({
  requirePermission: vi.fn(),
}));

import { executeConfiguracaoUpdate } from "./configuracoes.actions";
import { ConfiguracaoError } from "./configuracoes.errors";
import {
  CONFIGURACOES_CATALOGO,
  NOTIFICACOES_RH_EMAILS,
} from "./configuracoes.catalog";
import { ConfiguracaoService } from "./configuracoes.service";

const input = {
  chave: "admin.teste.limite",
  valor: "4",
  versao: "",
};

describe("action de configurações", () => {
  it("não contorna restrição do Admin pela ação genérica com permissão de segurança", async () => {
    const withTransaction = vi.fn();
    const authorizeAdmin = vi.fn().mockRejectedValue(new Error("negado"));
    const service = new ConfiguracaoService(
      CONFIGURACOES_CATALOGO,
      { findManyByKeys: vi.fn(), withTransaction },
      authorizeAdmin,
    );
    const result = await executeConfiguracaoUpdate(
      {
        chave: NOTIFICACOES_RH_EMAILS,
        valor: JSON.stringify("rh@cifraengenharia.com.br"),
        versao: "",
      },
      {
        findPermission: (chave) =>
          CONFIGURACOES_CATALOGO.require(chave).permissao,
        authorize: vi
          .fn()
          .mockResolvedValue({ usuarioId: "regular-com-permissao" }),
        update: async (data, context) => {
          await service.update(data, context);
        },
        requestIdFactory: () => "request-test",
      },
    );
    expect(result.status).toBe("ERRO");
    expect(authorizeAdmin).toHaveBeenCalledOnce();
    expect(withTransaction).not.toHaveBeenCalled();
  });
  it.each([
    [new ConfiguracaoError("CONFIGURACAO_CONFLITO_VERSAO"), "WARN"],
    [new Error("provider-secret"), "ERROR"],
  ])(
    "classifica falha controlada/inesperada e mantém o identificador na resposta",
    async (error, level) => {
      const log = vi.spyOn(console, "info").mockImplementation(() => {});
      try {
        const result = await executeConfiguracaoUpdate(input, {
          findPermission: vi.fn().mockReturnValue("admin.configuracoes.editar"),
          authorize: vi.fn().mockResolvedValue({ usuarioId: "usuario-1" }),
          update: vi.fn().mockRejectedValue(error),
          requestIdFactory: () => "request-action",
        });
        expect(result).toMatchObject({
          status: "ERRO",
          correlationId: "request-action",
        });
        expect(JSON.parse(log.mock.calls.at(-1)![0] as string)).toMatchObject({
          level,
          correlationId: "request-action",
        });
        expect(JSON.stringify({ result, logs: log.mock.calls })).not.toContain(
          "provider-secret",
        );
      } finally {
        log.mockRestore();
      }
    },
  );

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
      correlationId: "request-1",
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
      correlationId: "request-1",
    });

    expect(findPermission).not.toHaveBeenCalled();
  });

  it("gera o identificador antes da autorização e correlaciona o log do erro", async () => {
    const log = vi.spyOn(console, "info").mockImplementation(() => {});
    const requestIdFactory = vi.fn().mockReturnValue("request-early");
    try {
      const result = await executeConfiguracaoUpdate(input, {
        findPermission: vi.fn(),
        authorize: vi.fn().mockRejectedValue(new Error("segredo interno")),
        update: vi.fn(),
        requestIdFactory,
      });
      expect(result).toMatchObject({
        status: "ERRO",
        correlationId: "request-early",
      });
      expect(requestIdFactory).toHaveBeenCalledOnce();
      expect(log.mock.calls.map(([entry]) => entry).join(" ")).toContain(
        "request-early",
      );
      expect(log.mock.calls.map(([entry]) => entry).join(" ")).not.toContain(
        "segredo interno",
      );
    } finally {
      log.mockRestore();
    }
  });
});
