import { randomUUID } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { TemporaryPasswordHmac } from "@/modules/auth/senha-temporaria/credential";
import type {
  AdminTransfer,
  AdminTransferTransaction,
  CandidateSession,
} from "./substituicao-admin.contracts";
import { AdminTransferService } from "./substituicao-admin.service";

const actor = randomUUID();
const email = "sucessor@cifraengenharia.com.br";
function setup() {
  let now = new Date("2026-10-30T12:00:00Z");
  let op: AdminTransfer | null = null;
  const sessions = new Map<string, CandidateSession>();
  let identity: {
    id: string;
    email: string;
    operacaoId: string;
    senhaTentativaId: string | null;
  } | null = null;
  const tx: AdminTransferTransaction = {
    reconciliationPending: vi.fn(async () => false),
    currentAdmin: vi.fn(async (id) => id === actor),
    find: vi.fn(async (id) => (op?.id === id ? structuredClone(op) : null)),
    latest: vi.fn(async () => op && structuredClone(op)),
    byEmail: vi.fn(async (value) =>
      op?.email === value ? structuredClone(op) : null,
    ),
    emailOccupied: vi.fn(async () => false),
    create: vi.fn(async (value) => {
      op = structuredClone(value);
    }),
    save: vi.fn(async (value) => {
      op = structuredClone(value);
    }),
    revokeCandidates: vi.fn(async () => {
      sessions.clear();
    }),
    session: vi.fn(async (id) => sessions.get(id) ?? null),
    saveSession: vi.fn(async (s) => {
      sessions.set(s.sessionId, structuredClone(s));
    }),
    countAttempts: vi.fn(async () => ({ ip: 0, identity: 0 })),
    recordAttempt: vi.fn(async () => {}),
    audit: vi.fn(async () => {}),
    critical: vi.fn(async () => {}),
    replace: vi.fn(async () => randomUUID()),
  };
  const repository = {
    transaction: async <T>(
      fn: (value: AdminTransferTransaction) => Promise<T>,
    ) => {
      const before = structuredClone(op);
      const oldSessions = structuredClone(sessions);
      try {
        return await fn(tx);
      } catch (error) {
        op = before;
        sessions.clear();
        oldSessions.forEach((v, k) => sessions.set(k, v));
        throw error;
      }
    },
  };
  const auth = {
    identity: vi.fn(async () => identity),
    create: vi.fn(
      async (value: Pick<AdminTransfer, "id" | "email" | "authUserId">) => {
        identity = {
          id: value.authUserId,
          email: value.email,
          operacaoId: value.id,
          senhaTentativaId: null,
        };
      },
    ),
    password: vi.fn(
      async (
        _id: string,
        _password: string,
        context: { operacaoId: string; tentativaId: string },
      ) => {
        identity = { ...identity!, senhaTentativaId: context.tentativaId };
      },
    ),
    delete: vi.fn(async () => {
      identity = null;
    }),
  };
  const policy = {
    getTemporaryPasswordPolicy: async () => ({
      validadeMinutos: 30,
      tentativasMaximas: 3,
    }),
    getSessionPolicy: async () => ({
      timeoutInatividadeMinutos: 240,
      duracaoMaximaHoras: 8,
    }),
    validatePassword: vi.fn(async () => {}),
  };
  const service = new AdminTransferService(
    repository,
    auth,
    policy,
    async () => ({ usuarioId: actor }),
    new TemporaryPasswordHmac(() => Buffer.alloc(32, 41)),
    () => now,
    async () => {},
  );
  const start = () =>
    service.start({ operacaoId: randomUUID(), email, confirmacaoEmail: email });
  async function candidate(password: string) {
    const value = await service.consume({ email, password, ip: "127.0.0.1" });
    const claims = {
      sub: value.authUserId,
      email,
      session_id: randomUUID(),
      iat: Math.floor(now.getTime() / 1000),
    };
    await service.bindSession(value, claims);
    return claims;
  }
  return {
    service,
    auth,
    tx,
    policy,
    start,
    candidate,
    read: () => structuredClone(op!),
    time: (value: Date) => {
      now = value;
    },
    corruptIdentity: () => {
      identity = { ...identity!, operacaoId: randomUUID() };
    },
    showLatePassword: () => {
      identity = { ...identity!, senhaTentativaId: op!.senhaTentativaId };
    },
  };
}

describe("substituição do Admin", () => {
  it("não retoma o fluxo original enquanto a reconciliação tem escrita pendente", async () => {
    const f = setup();
    const started = await f.start();
    vi.mocked(f.tx.reconciliationPending).mockResolvedValue(true);
    await expect(
      f.service.adminAction({
        id: started.operation.id,
        versao: f.read().versao,
        acao: "REEMITIR",
      }),
    ).rejects.toMatchObject({ code: "EM_ANDAMENTO" });
  });
  it("mantém candidatura separada, HMAC e prazo fixo; só promove após senha e confirmação", async () => {
    const s = setup();
    const issued = await s.start();
    expect(s.read()).toMatchObject({
      status: "PRONTA",
      geracao: 1,
      identidadeConfirmada: true,
    });
    expect(s.read().senhaHmac).toMatch(/^[a-f0-9]{64}$/);
    expect(JSON.stringify(s.read())).not.toContain(issued.password!);
    expect(s.tx.replace).not.toHaveBeenCalled();
    const claims = await s.candidate(issued.password!);
    await expect(s.service.resolve(claims)).resolves.toMatchObject({
      status: "CANDIDATURA_ADMIN",
    });
    const current = s.read();
    await s.service.confirm(
      {
        operacaoId: current.id,
        versao: current.versao,
        password: "Definitiva!321",
        confirmation: "Definitiva!321",
        assumir: true,
      },
      claims,
    );
    expect(s.auth.password).toHaveBeenCalledBefore(vi.mocked(s.tx.replace));
    expect(s.read()).toMatchObject({ status: "CONCLUIDA", senhaHmac: null });
    await expect(s.service.resolve(claims)).resolves.toBeNull();
    await expect(
      s.service.confirm(
        {
          operacaoId: current.id,
          versao: current.versao,
          password: "",
          confirmation: "",
          assumir: true,
        },
        claims,
      ),
    ).resolves.toMatchObject({ status: "CONCLUIDA" });
    expect(s.tx.replace).toHaveBeenCalledTimes(1);
  });
  it("rejeita executor regular ou histórico mesmo que o chamador passe um id", async () => {
    const s = setup();
    vi.mocked(s.tx.currentAdmin).mockResolvedValue(false);
    await expect(s.start()).rejects.toThrow();
    expect(s.auth.create).not.toHaveBeenCalled();
  });
  it("rejeita e-mail ocupado e domínio externo antes do Auth", async () => {
    const s = setup();
    vi.mocked(s.tx.emailOccupied).mockResolvedValue(true);
    await expect(s.start()).rejects.toThrow();
    expect(s.auth.create).not.toHaveBeenCalled();
    await expect(
      s.service.start({
        operacaoId: randomUUID(),
        email: "fora@example.test",
        confirmacaoEmail: "fora@example.test",
      }),
    ).rejects.toThrow();
  });
  it("uma candidatura por vez e repetição da preparação não recupera senha", async () => {
    const s = setup();
    const first = await s.start();
    await expect(s.start()).rejects.toThrow();
    const replay = await s.service.start({
      operacaoId: s.read().id,
      email,
      confirmacaoEmail: email,
    });
    expect(replay.password).toBeUndefined();
    expect(first.password).toBeTruthy();
    expect(s.auth.create).toHaveBeenCalledTimes(1);
  });
  it("temporária tem uso único e bloqueia na terceira falha", async () => {
    const s = setup();
    const first = await s.start();
    for (let n = 0; n < 3; n++)
      await expect(
        s.service.consume({ email, password: "errada", ip: "127.0.0.1" }),
      ).rejects.toThrow();
    expect(s.read()).toMatchObject({ tentativasFalhas: 3, senhaHmac: null });
    await expect(
      s.service.consume({ email, password: first.password!, ip: "127.0.0.1" }),
    ).rejects.toThrow();
    const reissued = await s.service.adminAction({
      id: s.read().id,
      versao: s.read().versao,
      acao: "REEMITIR",
    });
    await s.candidate(reissued.password!);
    await expect(
      s.service.consume({
        email,
        password: reissued.password!,
        ip: "127.0.0.1",
      }),
    ).rejects.toThrow();
  });
  it("reemitir revoga sessões e não prorroga 24h nem aceita bind obsoleto", async () => {
    const s = setup();
    const first = await s.start();
    const claims = await s.candidate(first.password!);
    const before = s.read();
    s.time(new Date(before.createdAt.getTime() + 20 * 60_000));
    const second = await s.service.adminAction({
      id: before.id,
      versao: before.versao,
      acao: "REEMITIR",
    });
    expect(s.read().expiraEm).toEqual(before.expiraEm);
    expect(second.password).not.toBe(first.password);
    expect(s.read().geracao).toBe(2);
    await expect(s.service.resolve(claims)).resolves.toBeNull();
    await expect(
      s.service.bindSession(
        {
          operacaoId: before.id,
          geracao: 1,
          authUserId: before.authUserId,
          email,
        },
        claims,
      ),
    ).rejects.toThrow();
  });
  it("expira temporária e candidatura mesmo após preparar senha no Auth", async () => {
    const s = setup();
    const first = await s.start();
    const before = s.read();
    s.time(new Date(before.createdAt.getTime() + 30 * 60_000));
    await expect(
      s.service.consume({ email, password: first.password!, ip: "127.0.0.1" }),
    ).rejects.toThrow();
    const second = await s.service.adminAction({
      id: before.id,
      versao: s.read().versao,
      acao: "REEMITIR",
    });
    const claims = await s.candidate(second.password!);
    s.auth.password.mockImplementationOnce(async () => {
      s.time(new Date(before.expiraEm));
    });
    await expect(
      s.service.confirm(
        {
          operacaoId: before.id,
          versao: s.read().versao,
          password: "Definitiva!321",
          confirmation: "Definitiva!321",
          assumir: true,
        },
        claims,
      ),
    ).rejects.toThrow();
    expect(s.tx.replace).not.toHaveBeenCalled();
    await expect(s.service.resolve(claims)).resolves.toBeNull();
    await s.service.adminAction({
      id: before.id,
      versao: s.read().versao,
      acao: "RETOMAR",
    });
    expect(s.read().status).toBe("EXPIRADA");
  });
  it("resposta perdida na criação é reconciliada por id e marcador sem duplicação", async () => {
    const s = setup();
    const create = s.auth.create.getMockImplementation()!;
    s.auth.create.mockImplementationOnce(async (op) => {
      await create(op);
      throw new Error("timeout");
    });
    await s.start();
    expect(s.auth.create).toHaveBeenCalledTimes(1);
    expect(s.read().status).toBe("PRONTA");
  });
  it("ausência após criação incerta não autoriza nova escrita nem encerra limpeza", async () => {
    const s = setup();
    s.auth.create.mockRejectedValue(Error("resposta desconhecida"));
    await s.start();
    expect(s.read()).toMatchObject({
      status: "PREPARADA",
      criacaoIncerta: true,
      inconsistente: true,
    });
    expect(s.auth.create).toHaveBeenCalledTimes(1);
    await s.service.adminAction({
      id: s.read().id,
      versao: s.read().versao,
      acao: "RETOMAR",
    });
    expect(s.auth.create).toHaveBeenCalledTimes(1);
    await s.service.adminAction({
      id: s.read().id,
      versao: s.read().versao,
      acao: "CANCELAR",
    });
    expect(s.read()).toMatchObject({
      status: "CANCELANDO",
      inconsistente: true,
    });
    expect(s.auth.delete).not.toHaveBeenCalled();
  });
  it("cancelamento exclui somente identidade própria, preserva histórico e bloqueia sessões", async () => {
    const s = setup();
    const first = await s.start();
    const claims = await s.candidate(first.password!);
    await s.service.adminAction({
      id: s.read().id,
      versao: s.read().versao,
      acao: "CANCELAR",
    });
    expect(s.read().status).toBe("CANCELADA");
    expect(s.auth.delete).toHaveBeenCalledTimes(1);
    await expect(s.service.resolve(claims)).resolves.toBeNull();
    expect(s.tx.replace).not.toHaveBeenCalled();
  });
  it("identidade divergente não é adotada nem excluída e gera pendência crítica", async () => {
    const s = setup();
    await s.start();
    s.corruptIdentity();
    await s.service.adminAction({
      id: s.read().id,
      versao: s.read().versao,
      acao: "CANCELAR",
    });
    expect(s.auth.delete).not.toHaveBeenCalled();
    expect(s.read()).toMatchObject({
      status: "CANCELANDO",
      inconsistente: true,
    });
    expect(s.tx.critical).toHaveBeenCalled();
  });
  it("falhas de exclusão usam 3 tentativas persistidas e mantêm a operação aberta", async () => {
    const s = setup();
    await s.start();
    s.auth.delete.mockRejectedValue(new Error("provedor"));
    await s.service.adminAction({
      id: s.read().id,
      versao: s.read().versao,
      acao: "CANCELAR",
    });
    expect(s.read()).toMatchObject({
      status: "CANCELANDO",
      tentativasExclusao: 3,
      inconsistente: true,
    });
    await s.service.adminAction({
      id: s.read().id,
      versao: s.read().versao,
      acao: "RETOMAR",
    });
    expect(s.auth.delete).toHaveBeenCalledTimes(3);
  });
  it("falha do banco na promoção mantém a candidatura retomável sem recriar identidade", async () => {
    const s = setup();
    const first = await s.start();
    const claims = await s.candidate(first.password!);
    vi.mocked(s.tx.replace).mockRejectedValueOnce(new Error("banco"));
    const input = {
      operacaoId: s.read().id,
      versao: s.read().versao,
      password: "Definitiva!321",
      confirmation: "Definitiva!321",
      assumir: true,
    };
    await expect(s.service.confirm(input, claims)).rejects.toThrow();
    expect(s.read().status).toBe("CONFIRMANDO");
    await s.service.confirm(
      {
        ...input,
        versao: s.read().versao,
        password: "OutraDefinitiva!321",
        confirmation: "OutraDefinitiva!321",
      },
      claims,
    );
    expect(s.read().status).toBe("CONCLUIDA");
    expect(s.auth.password).toHaveBeenCalledTimes(2);
    expect(s.auth.password).toHaveBeenLastCalledWith(
      s.read().authUserId,
      "OutraDefinitiva!321",
      expect.objectContaining({ operacaoId: input.operacaoId }),
    );
  });
  it("rejeita confirmação sem posse, obsoleta, sem sessão ou de identidade distinta", async () => {
    const s = setup();
    const first = await s.start();
    const claims = await s.candidate(first.password!);
    const input = {
      operacaoId: s.read().id,
      versao: s.read().versao,
      password: "Definitiva!321",
      confirmation: "Definitiva!321",
      assumir: true,
    };
    await expect(
      s.service.confirm({ ...input, assumir: false }, claims),
    ).rejects.toThrow();
    await expect(
      s.service.confirm({ ...input, versao: 0 }, claims),
    ).rejects.toThrow();
    await expect(
      s.service.confirm(input, { ...claims, session_id: randomUUID() }),
    ).rejects.toThrow();
    await expect(
      s.service.confirm(input, { ...claims, sub: randomUUID() }),
    ).rejects.toThrow();
    expect(s.auth.password).not.toHaveBeenCalled();
  });
  it("sessão restrita não renova seus limites absolutos e exige snapshot local", async () => {
    const s = setup();
    const first = await s.start();
    const claims = await s.candidate(first.password!);
    const began = s.read().createdAt.getTime();
    await expect(
      s.service.resolve({ ...claims, session_id: randomUUID() }),
    ).resolves.toBeNull();
    for (let hour = 1; hour < 8; hour++) {
      s.time(new Date(began + hour * 60 * 60_000));
      expect((await s.service.resolve(claims))?.status).toBe(
        "CANDIDATURA_ADMIN",
      );
    }
    s.time(new Date(began + 8 * 60 * 60_000));
    await expect(s.service.resolve(claims)).resolves.toBeNull();
    const idle = setup();
    const second = await idle.start();
    const idleClaims = await idle.candidate(second.password!);
    idle.time(new Date(idle.read().createdAt.getTime() + 4 * 60 * 60_000));
    await expect(idle.service.resolve(idleClaims)).resolves.toBeNull();
  });
  it("resposta de senha perdida já aplicada é conferida pelo marcador sem outra escrita", async () => {
    const s = setup();
    const first = await s.start();
    const claims = await s.candidate(first.password!);
    const write = s.auth.password.getMockImplementation()!;
    s.auth.password.mockImplementationOnce(async (...args) => {
      await write(...args);
      throw Error("resposta perdida");
    });
    await s.service.confirm(
      {
        operacaoId: s.read().id,
        versao: s.read().versao,
        password: "Definitiva!321",
        confirmation: "Definitiva!321",
        assumir: true,
      },
      claims,
    );
    expect(s.read()).toMatchObject({
      status: "CONCLUIDA",
      senhaIncerta: false,
    });
    expect(s.auth.password).toHaveBeenCalledTimes(1);
  });
  it("senha incerta impede nova escrita e reemissão até conferir o efeito tardio", async () => {
    const s = setup();
    const first = await s.start();
    const claims = await s.candidate(first.password!);
    const write = s.auth.password.getMockImplementation()!;
    s.auth.password.mockRejectedValueOnce(Error("resultado desconhecido"));
    const input = {
      operacaoId: s.read().id,
      versao: s.read().versao,
      password: "Definitiva!321",
      confirmation: "Definitiva!321",
      assumir: true,
    };
    await expect(s.service.confirm(input, claims)).rejects.toThrow();
    expect(s.read()).toMatchObject({
      senhaIncerta: true,
      status: "CONFIRMANDO",
    });
    expect(s.tx.replace).not.toHaveBeenCalled();
    const reissue = await s.service.adminAction({
      id: s.read().id,
      versao: s.read().versao,
      acao: "REEMITIR",
    });
    expect(reissue.password).toBeUndefined();
    expect(s.read().geracao).toBe(1);
    await expect(
      s.service.confirm({ ...input, versao: s.read().versao }, claims),
    ).rejects.toThrow();
    expect(s.auth.password).toHaveBeenCalledTimes(1);
    s.showLatePassword();
    s.auth.password.mockImplementation(write);
    await s.service.confirm(
      {
        ...input,
        versao: s.read().versao,
        password: "OutraDefinitiva!321",
        confirmation: "OutraDefinitiva!321",
      },
      claims,
    );
    expect(s.auth.password).toHaveBeenCalledTimes(2);
    expect(s.read().status).toBe("CONCLUIDA");
  });
});
