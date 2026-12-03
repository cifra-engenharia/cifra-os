import { randomUUID } from "node:crypto";
import { describe, expect, it, vi } from "vitest";

import { Prisma } from "@/generated/prisma/client";
import { sanitizeAdminAuditRead, writeAdminAudit } from "./admin-audit";

function fixture() {
  const create = vi.fn().mockResolvedValue({});
  const tx = { auditoria: { create } } as unknown as Prisma.TransactionClient;
  const input = {
    entity: "USUARIO" as const,
    entityId: randomUUID(),
    action: "ALTERACAO_STATUS" as const,
    actorId: randomUUID(),
    requestId: randomUUID(),
    at: new Date("2026-10-01T12:00:00Z"),
    before: { status: "ATIVO" },
    after: { status: "INATIVO" },
    changedFields: ["status"],
    version: 2,
  };
  return { tx, create, input };
}

describe("auditoria administrativa", () => {
  it("projeta estados de notificação sem título, conteúdo ou credenciais", async () => {
    const { tx, create, input } = fixture();
    const after = {
      usuarioId: randomUUID(),
      status: "LIDA",
      criticidade: "ALTA",
      lidaEm: "2026-10-07T12:00:00Z",
      arquivadaEm: null,
    };
    await writeAdminAudit(tx, {
      ...input,
      entity: "NOTIFICACAO",
      before: { status: "NOVA" },
      after: {
        ...after,
        titulo: "titulo-privado",
        conteudo: "conteudo-privado",
        token: "credencial-ficticia",
      },
      changedFields: ["status", "lidaEm", "conteudo"],
    });
    const data = create.mock.calls[0][0].data;
    expect(data.dadosNovos).toEqual(after);
    expect(data.camposAlterados).toEqual(["status", "lidaEm"]);
    expect(JSON.stringify(data)).not.toMatch(/privado|credencial-ficticia/);
  });
  it("registra executor, entidade, ação, data, resumo, snapshots e correlação", async () => {
    const { tx, create, input } = fixture();
    await writeAdminAudit(tx, input);
    expect(create).toHaveBeenCalledWith({
      data: {
        modulo: "ADMIN",
        entidade: "USUARIO",
        entidadeId: input.entityId,
        acao: "ALTERACAO_STATUS",
        usuarioId: input.actorId,
        requestId: input.requestId,
        createdAt: input.at,
        resumo: "Usuário: alteração de status.",
        dadosAnteriores: input.before,
        dadosNovos: input.after,
        camposAlterados: ["status"],
        versaoEntidade: 2,
        criticidade: "NORMAL",
      },
    });
  });

  it("descarta credenciais, objetos completos e campos desconhecidos antes de persistir", async () => {
    const { tx, create, input } = fixture();
    await writeAdminAudit(tx, {
      ...input,
      before: { status: "ATIVO", senha: "old-password", senhaHmac: "digest" },
      after: {
        status: "INATIVO",
        password: "new-password",
        access_token: "token-value",
        metadata: { privateKey: "key-value" },
        segredo: "secret-value",
        stack: "raw-error",
      },
      changedFields: ["status", "new-password", "senhaHmac"],
    });
    const data = create.mock.calls[0][0].data;
    expect(data.dadosAnteriores).toEqual({ status: "ATIVO" });
    expect(data.dadosNovos).toEqual({ status: "INATIVO" });
    expect(data.camposAlterados).toEqual(["status"]);
    expect(JSON.stringify(data)).not.toMatch(
      /old-password|new-password|digest|token-value|key-value|secret-value|raw-error/,
    );
  });

  it("mantém a UF de lotação na gravação e na leitura da auditoria de usuário", async () => {
    const { tx, create, input } = fixture();
    await writeAdminAudit(tx, {
      ...input,
      action: "CRIACAO",
      before: undefined,
      after: { status: "ATIVO", uf_lotacao: "PI" },
      changedFields: ["status", "uf_lotacao"],
    });

    const data = create.mock.calls[0][0].data;
    expect(data.dadosNovos).toEqual({ status: "ATIVO", uf_lotacao: "PI" });
    expect(data.camposAlterados).toEqual(["status", "uf_lotacao"]);
    expect(sanitizeAdminAuditRead("USUARIO", data.dadosNovos)).toEqual(
      data.dadosNovos,
    );
    expect(sanitizeAdminAuditRead("USUARIO", { uf_lotacao: "SP" })).toEqual({});
    await expect(
      writeAdminAudit(tx, { ...input, after: { uf_lotacao: "SP" } }),
    ).rejects.toThrow("Evento de auditoria inválido.");
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("protege integralmente before e after de secrets, inclusive criação", async () => {
    const { tx, create, input } = fixture();
    await writeAdminAudit(tx, {
      ...input,
      entity: "SECRET",
      action: "CRIACAO",
      before: undefined,
      after: { valor: "sensitive", ciphertext: "encrypted" },
      changedFields: ["sensitive"],
    });
    expect(create.mock.calls[0][0].data).toMatchObject({
      dadosAnteriores: "[PROTEGIDO]",
      dadosNovos: "[PROTEGIDO]",
      camposAlterados: ["valor"],
      resumo: "Secret: criação.",
    });
    expect(JSON.stringify(create.mock.calls)).not.toMatch(
      /sensitive|encrypted/,
    );
  });

  it.each([
    "PERFIL",
    "PERMISSAO",
    "ADMIN",
    "NOTIFICACAO",
    "PENDENCIA_ADMINISTRATIVA",
  ] as const)(
    "disponibiliza contrato sanitizado para %s sem antecipar o fluxo",
    async (entity) => {
      const { tx, create, input } = fixture();
      await writeAdminAudit(tx, {
        ...input,
        entity,
        action: "CRIACAO",
        before: undefined,
        after: { token: "sensitive" },
        changedFields: ["token"],
      });
      expect(create.mock.calls[0][0].data).toMatchObject({
        entidade: entity,
        dadosAnteriores: Prisma.DbNull,
        dadosNovos: {},
        camposAlterados: [],
      });
    },
  );

  it("rejeita contexto inválido sem registrar dados nem expor a entrada no erro", async () => {
    const { tx, create, input } = fixture();
    await expect(
      writeAdminAudit(tx, { ...input, requestId: "sensitive-token" }),
    ).rejects.toThrow("Evento de auditoria inválido.");
    await expect(
      writeAdminAudit(tx, { ...input, after: { status: "sensitive-token" } }),
    ).rejects.toThrow("Evento de auditoria inválido.");
    expect(create).not.toHaveBeenCalled();
  });

  it("propaga falha de persistência para a transação chamadora", async () => {
    const { tx, create, input } = fixture();
    const failure = new Error("audit unavailable");
    create.mockRejectedValueOnce(failure);
    await expect(writeAdminAudit(tx, input)).rejects.toBe(failure);
  });

  it("projeta estados, recorrência e vínculos de pendências sem texto livre ou credenciais", async () => {
    const { tx, create, input } = fixture();
    const after = {
      status: "EM_ANALISE",
      prioridade: "CRITICA",
      responsavelId: input.actorId,
      anteriorId: input.entityId,
      primeiraOcorrenciaEm: input.at.toISOString(),
      ultimaOcorrenciaEm: input.at.toISOString(),
      contadorRecorrencia: 3,
    };
    await writeAdminAudit(tx, {
      ...input,
      entity: "PENDENCIA_ADMINISTRATIVA",
      before: undefined,
      after: {
        ...after,
        descricao: "texto-sensivel",
        alvo: "alvo-sensivel",
        eventoId: "evento-sensivel",
        token: "credencial-sensivel",
      },
      changedFields: [
        "prioridade",
        "contadorRecorrencia",
        "descricao",
        "token",
      ],
    });
    expect(create.mock.calls[0][0].data).toMatchObject({
      dadosNovos: after,
      camposAlterados: ["prioridade", "contadorRecorrencia"],
    });
    expect(JSON.stringify(create.mock.calls)).not.toMatch(
      /texto-sensivel|alvo-sensivel|evento-sensivel|credencial-sensivel/,
    );
  });
});
