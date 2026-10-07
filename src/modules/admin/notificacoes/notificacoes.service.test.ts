import { randomUUID } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { AuthorizationError } from "@/modules/auth/authorization/authorization.errors";
import { NotificacaoService } from "./notificacoes.service";
import type {
  NotificacaoRepository,
  NotificacaoTransaction,
  NotificacaoRecord,
} from "./notificacoes.repository";

const recipient = randomUUID();
const context = { requestId: randomUUID(), actorId: null };
const input = {
  destinatarioId: recipient,
  titulo: "Aviso interno",
  conteudo: "Confira o aviso.",
  criticidade: "ALTA",
};
function setup() {
  let record: NotificacaoRecord | null = null;
  const tx: NotificacaoTransaction = {
    create: vi.fn(
      async (data) =>
        (record = {
          ...data,
          id: randomUUID(),
          status: "NOVA",
          lidaEm: null,
          arquivadaEm: null,
          createdAt: new Date(),
        }),
    ),
    findForUpdate: vi.fn(async (id, destinatarioId) =>
      record && record.id === id && record.destinatarioId === destinatarioId
        ? record
        : null,
    ),
    update: vi.fn(
      async (_id, _recipient, data) => (record = { ...record!, ...data }),
    ),
    audit: vi.fn(async () => {}),
  };
  const repository: NotificacaoRepository = {
    withTransaction: vi.fn(async (operation) => operation(tx)),
    list: vi.fn(async () => ({
      items: record ? [record] : [],
      total: record ? 1 : 0,
    })),
    countNew: vi.fn(async () => (record?.status === "NOVA" ? 1 : 0)),
  };
  const authorize = vi.fn(async () => ({
    usuarioId: recipient,
    tipoUsuario: "ADMIN",
  }));
  const service = new NotificacaoService(repository, authorize);
  return { service, repository, tx, authorize };
}
describe("notificações por destinatário", () => {
  it("cria internamente como nova e lista/conta usando identidade da sessão", async () => {
    const { service, repository, tx } = setup();
    const created = await service.criar(input, context);
    expect(created.status).toBe("NOVA");
    expect(tx.audit).toHaveBeenCalledWith(
      expect.objectContaining({ before: null, after: created, ...context }),
    );
    expect(await service.listar({ pagina: "2", status: "NOVA" })).toMatchObject(
      { pagina: 1, totalPages: 1 },
    );
    expect(repository.list).toHaveBeenCalledWith(
      expect.objectContaining({
        destinatarioId: recipient,
        status: "NOVA",
        pageSize: 20,
      }),
    );
    expect(await service.contarNovas()).toBe(1);
    expect(repository.countNew).toHaveBeenCalledWith(recipient);
  });
  it("exige leitura antes de arquivar e mantém transições idempotentes", async () => {
    const { service, tx } = setup();
    const created = await service.criar(input, context);
    await expect(
      service.alterar(created.id, { acao: "ARQUIVAR" }, context),
    ).rejects.toMatchObject({ code: "NOTIFICACAO_NAO_LIDA" });
    const read = await service.alterar(created.id, { acao: "LER" }, context);
    expect(read).toMatchObject({
      status: "LIDA",
      lidaEm: expect.any(Date),
      arquivadaEm: null,
    });
    expect(await service.alterar(created.id, { acao: "LER" }, context)).toEqual(
      read,
    );
    const archived = await service.alterar(
      created.id,
      { acao: "ARQUIVAR" },
      context,
    );
    expect(archived).toMatchObject({
      status: "ARQUIVADA",
      lidaEm: read.lidaEm,
      arquivadaEm: expect.any(Date),
    });
    expect(await service.alterar(created.id, { acao: "LER" }, context)).toEqual(
      archived,
    );
    expect(
      await service.alterar(created.id, { acao: "ARQUIVAR" }, context),
    ).toEqual(archived);
    expect(tx.update).toHaveBeenCalledTimes(2);
    expect(tx.audit).toHaveBeenCalledTimes(3);
  });
  it("nem Admin acessa notificação alheia e corpo não define destinatário", async () => {
    const { service, authorize, tx } = setup();
    const created = await service.criar(input, context);
    authorize.mockResolvedValue({
      usuarioId: randomUUID(),
      tipoUsuario: "ADMIN",
    });
    await expect(
      service.alterar(created.id, { acao: "LER" }, context),
    ).rejects.toMatchObject({ code: "NOTIFICACAO_NAO_ENCONTRADA" });
    await expect(
      service.alterar(
        created.id,
        { acao: "LER", destinatarioId: recipient },
        context,
      ),
    ).rejects.toMatchObject({ code: "NOTIFICACAO_ENTRADA_INVALIDA" });
    await expect(
      service.listar({ destinatarioId: recipient }),
    ).rejects.toMatchObject({ code: "NOTIFICACAO_ENTRADA_INVALIDA" });
    expect(tx.update).not.toHaveBeenCalled();
  });
  it.each([
    "ACCESS_DENIED",
    "AUTHENTICATION_REQUIRED",
    "AUTHORIZATION_UNAVAILABLE",
  ] as const)("nega %s antes de acessar persistência", async (code) => {
    const { service, authorize, repository } = setup();
    authorize.mockRejectedValue(new AuthorizationError(code));
    await expect(service.listar({})).rejects.toBeInstanceOf(AuthorizationError);
    await expect(service.contarNovas()).rejects.toBeInstanceOf(
      AuthorizationError,
    );
    await expect(
      service.alterar(randomUUID(), { acao: "LER" }, context),
    ).rejects.toBeInstanceOf(AuthorizationError);
    expect(repository.withTransaction).not.toHaveBeenCalled();
    expect(repository.list).not.toHaveBeenCalled();
    expect(repository.countNew).not.toHaveBeenCalled();
  });
  it("rejeita entrada inválida sem revelar conteúdo e propaga falha de auditoria", async () => {
    const { service, tx } = setup();
    await expect(
      service.criar({ ...input, titulo: "" }, context),
    ).rejects.toThrow("Dados da notificação inválidos.");
    expect(tx.create).not.toHaveBeenCalled();
    tx.audit = vi.fn().mockRejectedValue(new Error("Falha de persistência"));
    await expect(service.criar(input, context)).rejects.toThrow(
      "Falha de persistência",
    );
  });
});
