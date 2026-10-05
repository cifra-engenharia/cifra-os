import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { UsuarioStatusService } from "./usuario-status.service";
import type {
  UsuarioStatusRecord,
  UsuarioStatusTransaction,
} from "./usuario-status.repository";

const id = randomUUID(),
  actorId = randomUUID();
let user: UsuarioStatusRecord;
const authorize = vi.fn(),
  audit = vi.fn(),
  revokeSessions = vi.fn(),
  update = vi.fn();
const transaction = vi.fn();
const service = () =>
  new UsuarioStatusService(
    {
      withTransaction: async <T>(
        fn: (tx: UsuarioStatusTransaction) => Promise<T>,
      ) => {
        transaction();
        return fn({ user: async () => user, update, revokeSessions, audit });
      },
    },
    authorize,
  );
async function save(extra: Record<string, unknown> = {}) {
  const preview = await service().read(id);
  return service().save(
    id,
    {
      versao: user.versao,
      acao: preview.acao,
      impacto: preview.impacto,
      confirmado: true,
      ...extra,
    },
    randomUUID(),
  );
}
beforeEach(() => {
  vi.clearAllMocks();
  user = {
    id,
    email: "u@example.test",
    tipoUsuario: "REGULAR",
    status: "ATIVO",
    versao: 1,
    temPerfilAtivo: true,
  };
  authorize.mockResolvedValue({ usuarioId: actorId });
  update.mockResolvedValue(true);
});
describe("ADM-008 service", () => {
  it.each(["ATIVO", "AGUARDANDO_ACESSO"] as const)(
    "inativa %s e audita motivo e executor",
    async (status) => {
      user.status = status;
      expect(
        await save({ motivo: "  Vínculo encerrado  ", revogarSessoes: true }),
      ).toMatchObject({ status: "INATIVO", versao: 2 });
      expect(update).toHaveBeenCalledWith(id, 1, "INATIVO");
      expect(revokeSessions).toHaveBeenCalledWith(id);
      expect(audit).toHaveBeenCalledWith(
        expect.objectContaining({
          actorId,
          action: "ALTERACAO_STATUS",
          before: { status },
          after: {
            status: "INATIVO",
            motivo: "Vínculo encerrado",
            sessoesEncerradas: true,
          },
        }),
      );
    },
  );
  it.each([true, false])(
    "reativa com perfil ativo=%s pelo destino do servidor",
    async (temPerfilAtivo) => {
      user.status = "INATIVO";
      user.temPerfilAtivo = temPerfilAtivo;
      const status = temPerfilAtivo ? "ATIVO" : "AGUARDANDO_ACESSO";
      expect(await save()).toMatchObject({ status });
      expect(revokeSessions).not.toHaveBeenCalled();
    },
  );
  it("não encerra sessões quando a opção não é escolhida", async () => {
    await save();
    expect(revokeSessions).not.toHaveBeenCalled();
  });
  it("autoriza antes de acessar persistência", async () => {
    authorize.mockRejectedValue(new Error("denied"));
    await expect(service().read(id)).rejects.toThrow("denied");
    await expect(service().save(id, {}, randomUUID())).rejects.toThrow(
      "denied",
    );
    expect(transaction).not.toHaveBeenCalled();
    expect(authorize).toHaveBeenCalledWith("admin.usuarios.alterar_status");
  });
  it("preserva conta Admin", async () => {
    user.tipoUsuario = "ADMIN";
    await expect(service().read(id)).rejects.toMatchObject({
      code: "CONTA_ADMIN",
    });
    await expect(
      service().save(
        id,
        {
          versao: 1,
          acao: "INATIVAR",
          confirmado: true,
          impacto: "a".repeat(64),
        },
        randomUUID(),
      ),
    ).rejects.toMatchObject({ code: "CONTA_ADMIN" });
    expect(update).not.toHaveBeenCalled();
  });
  it.each([
    { confirmado: false },
    { status: "ATIVO" },
    { actorId },
    { motivo: "x".repeat(501) },
    { revogarSessoes: "true" },
  ])("rejeita entrada inválida %j", async (extra) => {
    await expect(save(extra)).rejects.toThrow();
    expect(update).not.toHaveBeenCalled();
  });
  it("rejeita transição incompatível e versão antiga", async () => {
    await expect(save({ acao: "REATIVAR" })).rejects.toMatchObject({
      code: "TRANSICAO_INVALIDA",
    });
    await expect(save({ versao: 2 })).rejects.toMatchObject({
      code: "CONFLITO",
    });
    update.mockResolvedValue(false);
    await expect(save()).rejects.toMatchObject({ code: "CONFLITO" });
    expect(audit).not.toHaveBeenCalled();
  });
  it("rejeita mudança de impacto sem mudar a versão do usuário", async () => {
    user.status = "INATIVO";
    const preview = await service().read(id);
    user.temPerfilAtivo = false;
    await expect(
      service().save(
        id,
        {
          versao: 1,
          acao: "REATIVAR",
          confirmado: true,
          impacto: preview.impacto,
        },
        randomUUID(),
      ),
    ).rejects.toMatchObject({ code: "IMPACTO_ALTERADO" });
    expect(update).not.toHaveBeenCalled();
  });
});
