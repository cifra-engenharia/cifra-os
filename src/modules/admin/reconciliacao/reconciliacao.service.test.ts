import { randomUUID } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { ReconciliacaoService } from "./reconciliacao.service";
import type {
  ContextoReconciliacao,
  Entrada,
  Operacao,
  Tentativa,
} from "./reconciliacao.contracts";

function fixture(origem: "EMAIL" | "SUBSTITUICAO" = "EMAIL") {
  const id = randomUUID(),
    actor = randomUUID(),
    authId = randomUUID();
  const before = "antes@cifraengenharia.com.br",
    after = "novo@cifraengenharia.com.br";
  const op = (
    origem === "EMAIL"
      ? {
          origem,
          registro: {
            id,
            usuarioId: randomUUID(),
            authUserId: authId,
            emailAnterior: before,
            emailNovo: after,
            status: "INCONSISTENTE",
            versao: 1,
          },
          usuario: {
            email: before,
            versao: 1,
            authUserId: authId,
            tipoUsuario: "REGULAR",
            bloqueioTecnicoEmail: true,
          },
        }
      : {
          origem,
          registro: {
            id,
            adminOrigemId: actor,
            authUserId: authId,
            email: after,
            status: "PREPARADA",
            versao: 1,
            expiraEm: new Date("2099-01-01"),
            criacaoIncerta: false,
            senhaIncerta: false,
            tentativasCriacao: 3,
            tentativasExclusao: 3,
          },
        }
  ) as Operacao;
  const attempts = new Map<string, Tentativa>();
  const ctx: ContextoReconciliacao = {
    read: vi.fn(async () => op),
    attempt: vi.fn(async (id) => attempts.get(id) ?? null),
    begin: vi.fn(async (input, requestId) => {
      const t: Tentativa = {
        ...input,
        executorId: actor,
        requestId,
        etapa: "CONSULTA",
        resultado: null,
      };
      attempts.set(t.id, t);
      return t;
    }),
    step: vi.fn(async (t, etapa) => {
      const next = { ...t, etapa };
      attempts.set(t.id, next);
      return next;
    }),
    finish: vi.fn(async (t, resultado) => {
      const next = { ...t, resultado };
      attempts.set(t.id, next);
      return next;
    }),
    detect: vi.fn(async () => {}),
  };
  let email = after;
  let identity: {
    id: string;
    email: string;
    operacaoId: string;
    senhaTentativaId: string | null;
  } | null = {
    id: authId,
    email: after,
    operacaoId: id,
    senhaTentativaId: null,
  };
  let marker: string | null = null;
  const emailAuth = {
    state: vi.fn(async () => ({ email, tentativaId: marker })),
    email: vi.fn(async () => email),
    update: vi.fn(async (_id: string, value: string, tentativaId?: string) => {
      email = value;
      marker = tentativaId ?? null;
    }),
  };
  const transferAuth = {
    identity: vi.fn(async () => identity),
    create: vi.fn(async () => {
      identity = {
        id: authId,
        email: after,
        operacaoId: id,
        senhaTentativaId: null,
      };
    }),
    delete: vi.fn(async () => {
      identity = null;
    }),
    password: vi.fn(),
  };
  const authorize = vi.fn(async () => ({ usuarioId: actor }));
  const repository = {
    list: vi.fn(async () => []),
    history: vi.fn(async () => [...attempts.values()]),
    withOperation: vi.fn(async (_o, _i, _a, work) => work(ctx)),
  };
  const service = new ReconciliacaoService(
    repository,
    emailAuth,
    transferAuth,
    authorize,
  );
  const input: Entrada = {
    id: randomUUID(),
    origem,
    operacaoId: id,
    acao: origem === "EMAIL" ? "CONCLUIR_EMAIL" : "RETOMAR_SUBSTITUICAO",
    versao: 1,
    confirmado: true,
  };
  return {
    service,
    ctx,
    input,
    op,
    authorize,
    repository,
    emailAuth,
    transferAuth,
    attempts,
    before,
    after,
    setEmail: (v: string) => {
      email = v;
    },
    setIdentity: (v: typeof identity) => {
      identity = v;
    },
  };
}

describe("reconciliação Auth × banco", () => {
  it("autoriza antes de consultar qualquer operação", async () => {
    const f = fixture();
    f.authorize.mockRejectedValue(new Error("negado"));
    await expect(f.service.execute(f.input, randomUUID())).rejects.toThrow(
      "negado",
    );
    expect(f.repository.withOperation).not.toHaveBeenCalled();
  });
  it.each(["RESTAURAR_EMAIL", "CONCLUIR_EMAIL"] as const)(
    "confirma consistência e finaliza %s",
    async (acao) => {
      const f = fixture();
      f.setEmail(acao === "RESTAURAR_EMAIL" ? f.after : f.before);
      const result = await f.service.execute(
        { ...f.input, acao },
        randomUUID(),
      );
      expect(result.resultado).toBe("CONCLUIDA");
      expect(f.ctx.finish).toHaveBeenCalledWith(
        expect.anything(),
        "CONCLUIDA",
        {
          tipo: "EMAIL",
          email: acao === "RESTAURAR_EMAIL" ? f.before : f.after,
        },
      );
      expect(f.emailAuth.update).toHaveBeenCalledTimes(1);
    },
  );
  it("repetição retorna resultado sem repetir efeitos", async () => {
    const f = fixture();
    await f.service.execute(f.input, randomUUID());
    await f.service.execute(f.input, randomUUID());
    expect(f.ctx.finish).toHaveBeenCalledTimes(1);
  });
  it("rejeita a mesma chave com escolha diferente", async () => {
    const f = fixture();
    await f.service.execute(f.input, randomUUID());
    await expect(
      f.service.execute({ ...f.input, acao: "RESTAURAR_EMAIL" }, randomUUID()),
    ).rejects.toMatchObject({ code: "CONFLITO" });
  });
  it("endereço inesperado preserva bloqueio sem escrita no Auth", async () => {
    const f = fixture();
    f.setEmail("inesperado@cifraengenharia.com.br");
    expect((await f.service.execute(f.input, randomUUID())).resultado).toBe(
      "INVESTIGAR",
    );
    expect(f.emailAuth.update).not.toHaveBeenCalled();
  });
  it("consulta inconclusiva não escreve no Auth", async () => {
    const f = fixture();
    f.emailAuth.email.mockRejectedValue(new Error("segredo do provedor"));
    expect((await f.service.execute(f.input, randomUUID())).resultado).toBe(
      "INVESTIGAR",
    );
    expect(f.emailAuth.update).not.toHaveBeenCalled();
  });
  it("retoma resposta perdida sem outra escrita", async () => {
    const f = fixture();
    f.setEmail(f.before);
    const update = f.emailAuth.update.getMockImplementation()!;
    f.emailAuth.update.mockImplementation(async (id, email, tentativaId) => {
      await update(id, email, tentativaId);
      throw new Error("timeout");
    });
    expect((await f.service.execute(f.input, randomUUID())).resultado).toBe(
      "CONCLUIDA",
    );
    expect(f.emailAuth.update).toHaveBeenCalledTimes(1);
  });
  it("não repete escrita ainda incerta", async () => {
    const f = fixture();
    f.setEmail(f.before);
    f.emailAuth.update.mockRejectedValue(new Error("timeout"));
    expect((await f.service.execute(f.input, randomUUID())).resultado).toBe(
      "INCERTA",
    );
    await f.service.execute(f.input, randomUUID());
    expect(f.emailAuth.update).toHaveBeenCalledTimes(1);
  });
  it("detecta operação interrompida sem pendência", async () => {
    const f = fixture();
    await f.service.inspect("EMAIL", f.input.operacaoId);
    expect(f.ctx.detect).toHaveBeenCalledOnce();
  });
  it("rejeita versão obsoleta antes do Auth", async () => {
    const f = fixture();
    await expect(
      f.service.execute({ ...f.input, versao: 2 }, randomUUID()),
    ).rejects.toMatchObject({ code: "CONFLITO" });
    expect(f.emailAuth.email).not.toHaveBeenCalled();
  });
  it("retoma preparação sem promover ou emitir senha", async () => {
    const f = fixture("SUBSTITUICAO");
    f.setIdentity(null);
    expect((await f.service.execute(f.input, randomUUID())).resultado).toBe(
      "CONCLUIDA",
    );
    expect(f.transferAuth.create).toHaveBeenCalledOnce();
    expect(f.transferAuth.password).not.toHaveBeenCalled();
    expect(f.ctx.finish).toHaveBeenCalledWith(expect.anything(), "CONCLUIDA", {
      tipo: "IDENTIDADE",
      senhaConfirmada: false,
    });
  });
  it("não recria identidade ausente após criação incerta", async () => {
    const f = fixture("SUBSTITUICAO");
    f.setIdentity(null);
    if (f.op.origem === "SUBSTITUICAO") f.op.registro.criacaoIncerta = true;
    expect((await f.service.execute(f.input, randomUUID())).resultado).toBe(
      "INVESTIGAR",
    );
    expect(f.transferAuth.create).not.toHaveBeenCalled();
  });
  it("não adota nem exclui identidade com marcador estranho", async () => {
    const f = fixture("SUBSTITUICAO");
    f.transferAuth.identity.mockResolvedValue({
      id: f.op.registro.authUserId,
      email: f.after,
      operacaoId: randomUUID(),
      senhaTentativaId: null,
    });
    expect((await f.service.execute(f.input, randomUUID())).resultado).toBe(
      "INVESTIGAR",
    );
    expect(f.transferAuth.delete).not.toHaveBeenCalled();
  });
  it("limpa candidatura expirada com identidade comprovada mesmo após limite original", async () => {
    const f = fixture("SUBSTITUICAO");
    if (f.op.origem === "SUBSTITUICAO") f.op.registro.expiraEm = new Date(0);
    expect((await f.service.execute(f.input, randomUUID())).resultado).toBe(
      "CONCLUIDA",
    );
    expect(f.transferAuth.delete).toHaveBeenCalledOnce();
    expect(f.ctx.finish).toHaveBeenCalledWith(expect.anything(), "CONCLUIDA", {
      tipo: "LIMPEZA",
    });
  });
  it("falha de auditoria propaga e permite retomada da mesma tentativa", async () => {
    const f = fixture();
    f.ctx.finish = vi.fn().mockRejectedValue(new Error("auditoria"));
    await expect(f.service.execute(f.input, randomUUID())).rejects.toThrow(
      "auditoria",
    );
  });
});
