import { randomUUID } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { UsuarioEmailService } from "./usuario-email.service";
import { UsuarioEmailAuthRejection } from "./usuario-email.contracts";
import type {
  EmailOperation,
  EmailUser,
  PrepareEmailOperation,
  EmailAttempt,
  EmailOutcome,
} from "./usuario-email.contracts";

const id = randomUUID(),
  actorId = randomUUID();
const previous = "anterior@cifraengenharia.com.br";
const next = "novo@cifraengenharia.com.br";
function fixture() {
  const user: EmailUser = {
    id,
    authUserId: randomUUID(),
    email: previous,
    tipoUsuario: "REGULAR",
    versao: 1,
    bloqueioTecnicoEmail: false,
  };
  const operations = new Map<string, EmailOperation>();
  const repository = {
    withLock: async <T>(_id: string, run: () => Promise<T>) => run(),
    user: vi.fn(async () => ({ ...user })),
    operation: vi.fn(async (key: string) => operations.get(key) ?? null),
    pending: vi.fn(
      async () =>
        [...operations.values()].find((op) =>
          ["PREPARADA", "COMPENSANDO", "INCONSISTENTE"].includes(op.status),
        ) ?? null,
    ),
    prepare: vi.fn(async (data: PrepareEmailOperation) => {
      const op: EmailOperation = {
        ...data,
        id: data.operacaoId,
        status: "PREPARADA",
        authTentativaId: null,
        authEmailAlvo: null,
        authEscritaIncerta: false,
        authLegadoIncerto: false,
        tentativasAuth: 0,
        tentativasBanco: 0,
        tentativasCompensacao: 0,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      operations.set(op.id, op);
      user.bloqueioTecnicoEmail = true;
      return op;
    }),
    attempt: vi.fn(async (key: string, field: EmailAttempt) => {
      const op = operations.get(key)!;
      op[field]++;
      return { ...op };
    }),
    compensating: vi.fn(async (key: string) => {
      operations.get(key)!.status = "COMPENSANDO";
    }),
    authWrite: vi.fn(
      async (key: string, email: string, tentativaId: string) => {
        Object.assign(operations.get(key)!, {
          authTentativaId: tentativaId,
          authEmailAlvo: email,
          authEscritaIncerta: true,
        });
      },
    ),
    authConfirmed: vi.fn(async (key: string) => {
      operations.get(key)!.authEscritaIncerta = false;
    }),
    finish: vi.fn(async (key: string, status: EmailOutcome) => {
      const op = operations.get(key)!;
      if (status === "CONCLUIDA") {
        user.email = op.emailNovo;
        user.versao++;
      }
      op.status = status;
      user.bloqueioTecnicoEmail = status === "INCONSISTENTE";
    }),
  };
  let authEmail = previous;
  let marker: string | null = null;
  const auth = {
    state: vi.fn(async () => ({ email: authEmail, tentativaId: marker })),
    email: vi.fn(async () => authEmail),
    update: vi.fn(async (_id: string, email: string, tentativaId?: string) => {
      authEmail = email;
      marker = tentativaId ?? null;
    }),
  };
  const authorize = vi.fn(async () => ({ usuarioId: actorId }));
  const s = new UsuarioEmailService(
    repository,
    auth,
    authorize,
    async () => {},
  );
  const input = {
    operacaoId: randomUUID(),
    emailAnterior: previous,
    emailNovo: next,
    versao: 1,
    confirmado: true,
  };
  return {
    s,
    repository,
    auth,
    authorize,
    user,
    operations,
    input,
    authEmail: () => authEmail,
  };
}
describe("ADM-007", () => {
  it("timeout não repete nem compensa uma escrita sem prova", async () => {
    const f = fixture();
    f.auth.update.mockRejectedValue(new Error("timeout"));
    await expect(f.s.save(id, f.input, randomUUID())).rejects.toMatchObject({
      code: "INCONSISTENTE",
    });
    expect(f.auth.update).toHaveBeenCalledTimes(1);
    expect(f.operations.get(f.input.operacaoId)).toMatchObject({
      authEscritaIncerta: true,
      status: "INCONSISTENTE",
    });
    expect(f.user.bloqueioTecnicoEmail).toBe(true);
  });
  it("resposta perdida com marcador comprovado conclui sem outra escrita", async () => {
    const f = fixture(),
      update = f.auth.update.getMockImplementation()!;
    f.auth.update.mockImplementation(async (id, email, marker) => {
      await update(id, email, marker);
      throw new Error("timeout");
    });
    await expect(f.s.save(id, f.input, randomUUID())).resolves.toMatchObject({
      resultado: "CONCLUIDA",
    });
    expect(f.auth.update).toHaveBeenCalledTimes(1);
    expect(f.operations.get(f.input.operacaoId)).toMatchObject({
      authEscritaIncerta: false,
    });
  });
  it("falha de leitura antes de qualquer escrita no Auth não deixa bloqueio", async () => {
    const f = fixture();
    f.auth.email.mockRejectedValue(new Error("provider unavailable"));
    await expect(f.s.save(id, f.input, randomUUID())).rejects.toMatchObject({
      code: "AUTH_FALHOU",
    });
    expect(f.auth.update).not.toHaveBeenCalled();
    expect(f.user.bloqueioTecnicoEmail).toBe(false);
  });
  it("sincroniza e repete o mesmo resultado sem chamar Auth ou gravar outra vez", async () => {
    const f = fixture();
    expect(await f.s.save(id, f.input, randomUUID())).toMatchObject({
      resultado: "CONCLUIDA",
      email: next,
    });
    expect(await f.s.save(id, f.input, randomUUID())).toMatchObject({
      resultado: "CONCLUIDA",
      email: next,
    });
    expect(f.auth.update).toHaveBeenCalledTimes(1);
    expect(f.repository.finish).toHaveBeenCalledTimes(1);
    expect(f.authorize).toHaveBeenCalledWith("admin.usuarios.editar");
  });
  it("repete falhas transitórias no Auth e no banco", async () => {
    const f = fixture();
    f.auth.update.mockRejectedValueOnce(
      new UsuarioEmailAuthRejection("AUTH_FALHOU"),
    );
    f.repository.finish.mockRejectedValueOnce(new Error("database"));
    await expect(f.s.save(id, f.input, randomUUID())).resolves.toMatchObject({
      resultado: "CONCLUIDA",
    });
    expect(f.auth.update).toHaveBeenCalledTimes(2);
    expect(f.repository.finish).toHaveBeenCalledTimes(2);
  });
  it("rejeição definitiva do Auth não altera o e-mail local", async () => {
    const f = fixture();
    f.auth.update.mockRejectedValue(
      new UsuarioEmailAuthRejection("AUTH_FALHOU"),
    );
    await expect(f.s.save(id, f.input, randomUUID())).rejects.toMatchObject({
      code: "AUTH_FALHOU",
    });
    expect(f.user.email).toBe(previous);
    expect(f.user.bloqueioTecnicoEmail).toBe(false);
    expect(f.auth.update).toHaveBeenCalledTimes(3);
  });
  it("compensa falha no banco e preserva a conta regular", async () => {
    const f = fixture();
    const finish = f.repository.finish.getMockImplementation()!;
    f.repository.finish.mockImplementation(async (key, status) => {
      if (status === "CONCLUIDA") throw new Error("database");
      return finish(key, status);
    });
    await expect(f.s.save(id, f.input, randomUUID())).rejects.toMatchObject({
      code: "COMPENSADA",
    });
    expect(f.authEmail()).toBe(previous);
    expect(f.user.email).toBe(previous);
    expect(f.user.bloqueioTecnicoEmail).toBe(false);
  });
  it("falha de compensação mantém bloqueio e estado reconciliável", async () => {
    const f = fixture();
    const finish = f.repository.finish.getMockImplementation()!;
    f.repository.finish.mockImplementation(async (key, status) => {
      if (status === "CONCLUIDA") throw new Error("database");
      return finish(key, status);
    });
    const update = f.auth.update.getMockImplementation()!;
    f.auth.update.mockImplementation(async (uid, email, tentativaId) => {
      if (email === previous) throw new Error("private token");
      return update(uid, email, tentativaId);
    });
    await expect(f.s.save(id, f.input, randomUUID())).rejects.toMatchObject({
      code: "INCONSISTENTE",
    });
    expect(f.user.bloqueioTecnicoEmail).toBe(true);
    expect(f.operations.get(f.input.operacaoId)).toMatchObject({
      status: "INCONSISTENTE",
      emailAnterior: previous,
      emailNovo: next,
      executorId: actorId,
    });
    await expect(
      f.s.save(id, { ...f.input, operacaoId: randomUUID() }, randomUUID()),
    ).rejects.toMatchObject({ code: "BLOQUEADO" });
  });
  it("retoma após Auth alterado e antes da escrita local", async () => {
    const f = fixture();
    await f.repository.prepare({
      ...f.input,
      usuarioId: id,
      authUserId: f.user.authUserId,
      executorId: actorId,
      requestId: randomUUID(),
    });
    await f.auth.update(f.user.authUserId, next);
    f.auth.update.mockClear();
    await expect(f.s.save(id, f.input, randomUUID())).resolves.toMatchObject({
      resultado: "CONCLUIDA",
    });
    expect(f.auth.update).not.toHaveBeenCalled();
  });
  it.each([true, false])(
    "retomada com leitura indisponível não envia compensação: leituraRecuperada=%s",
    async (recovered) => {
      const f = fixture();
      await f.repository.prepare({
        ...f.input,
        usuarioId: id,
        authUserId: f.user.authUserId,
        executorId: actorId,
        requestId: randomUUID(),
      });
      await f.repository.attempt(f.input.operacaoId, "tentativasAuth");
      await f.auth.update(f.user.authUserId, next);
      f.auth.update.mockClear();
      if (recovered) {
        for (let i = 0; i < 6; i++)
          f.auth.email.mockRejectedValueOnce(new Error("provider unavailable"));
      } else {
        f.auth.email.mockRejectedValue(new Error("provider unavailable"));
      }
      const outcome = "INCONSISTENTE";
      await expect(f.s.save(id, f.input, randomUUID())).rejects.toMatchObject({
        code: outcome,
      });
      expect(f.auth.update).not.toHaveBeenCalled();
      expect(f.authEmail()).toBe(next);
      expect(f.user.email).toBe(previous);
      expect(f.user.bloqueioTecnicoEmail).toBe(true);
      expect(f.operations.get(f.input.operacaoId)).toMatchObject({
        status: outcome,
        tentativasAuth: 1,
        tentativasBanco: 0,
        tentativasCompensacao: 0,
      });
      await expect(f.s.save(id, f.input, randomUUID())).rejects.toMatchObject({
        code: outcome,
      });
      expect(f.auth.update).not.toHaveBeenCalled();
      expect(f.repository.finish).toHaveBeenCalledTimes(1);
    },
  );
  it.each([
    { confirmado: false },
    { confirmado: undefined },
    { emailNovo: "a@gmail.com" },
    { emailNovo: "inválido" },
    { emailNovo: previous },
  ])("rejeita entrada sem efeitos: %j", async (overrides) => {
    const f = fixture();
    await expect(
      f.s.save(id, { ...f.input, ...overrides }, randomUUID()),
    ).rejects.toBeDefined();
    expect(f.repository.prepare).not.toHaveBeenCalled();
    expect(f.auth.update).not.toHaveBeenCalled();
  });
  it("nega executor sem permissão antes de ler ou escrever", async () => {
    const f = fixture();
    f.authorize.mockRejectedValue(new Error("ACCESS_DENIED"));
    await expect(f.s.save(id, f.input, randomUUID())).rejects.toThrow(
      "ACCESS_DENIED",
    );
    expect(f.repository.user).not.toHaveBeenCalled();
  });
  it("nega conta Admin e confirmação desatualizada", async () => {
    const f = fixture();
    f.user.tipoUsuario = "ADMIN";
    await expect(f.s.save(id, f.input, randomUUID())).rejects.toMatchObject({
      code: "CONTA_ADMIN",
    });
    f.user.tipoUsuario = "REGULAR";
    f.user.versao++;
    await expect(f.s.save(id, f.input, randomUUID())).rejects.toMatchObject({
      code: "CONFLITO",
    });
    expect(f.auth.update).not.toHaveBeenCalled();
  });
  it("a mesma chave não aceita outro payload", async () => {
    const f = fixture();
    await f.s.save(id, f.input, randomUUID());
    await expect(
      f.s.save(
        id,
        { ...f.input, emailNovo: "outro@cifraengenharia.com.br" },
        randomUUID(),
      ),
    ).rejects.toMatchObject({ code: "CONFLITO" });
  });
});
