import { randomBytes, randomUUID } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { SecretCrypto } from "./secrets.crypto";
import { EnvironmentSecretKeyProvider } from "./secrets.keys";
import {
  SmtpSecretService,
  type ManagedSecret,
  type SmtpSecretRepository,
} from "./smtp-secret.service";

function setup() {
  let record: ManagedSecret | null = null;
  const repository: SmtpSecretRepository = {
    responsibleName: vi.fn(async () => "Maria Silva"),
    read: vi.fn(async () => record),
    save: vi.fn(async (next, expected) => {
      if ((record?.revisao ?? null) !== expected) throw new Error("conflito");
      record = next;
    }),
  };
  const authorize = vi.fn(async () => ({ id: randomUUID() }));
  const validate = vi.fn(
    async (): Promise<"VALIDA" | "INVALIDA" | "INCONCLUSIVA"> => "VALIDA",
  );
  const crypto = new SecretCrypto(
    new EnvironmentSecretKeyProvider({
      SECRETS_ACTIVE_KEY_VERSION: "test",
      SECRETS_MASTER_KEYS: JSON.stringify({
        test: randomBytes(32).toString("base64"),
      }),
    }),
  );
  const service = new SmtpSecretService(
    repository,
    crypto,
    authorize,
    validate,
  );
  return { service, repository, authorize, validate, record: () => record };
}
describe("gestão SMTP", () => {
  it("não expira por tempo e recusa leitores não declarados", async () => {
    const s = setup();
    await s.service.execute({
      acao: "salvar",
      senha: "duravel",
      revisao: null,
    });
    await s.service.execute({ acao: "ativar", revisao: 1, confirmada: true });
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2040-01-01"));
    try {
      expect(await s.service.resolve("legada", "notificacoes.entrega")).toBe(
        "duravel",
      );
    } finally {
      vi.useRealTimers();
    }
    await expect(s.service.resolve("legada", "admin")).rejects.toThrow();
  });
  it("falha de leitura nunca retorna à variável antiga", async () => {
    const s = setup();
    vi.mocked(s.repository.read).mockRejectedValue(new Error("senha=bruta"));
    await expect(
      s.service.resolve("legada", "notificacoes.entrega"),
    ).rejects.toThrow("Credencial SMTP indisponível.");
  });
  it("ativa somente com confirmação e preserva ativação após substituir", async () => {
    const s = setup();
    await s.service.execute({
      acao: "salvar",
      senha: "primeira",
      revisao: null,
    });
    await expect(
      s.service.execute({ acao: "ativar", revisao: 1 }),
    ).rejects.toThrow();
    await s.service.execute({ acao: "ativar", revisao: 1, confirmada: true });
    await s.service.execute({ acao: "salvar", senha: "segunda", revisao: 2 });
    expect(await s.service.resolve("legada", "notificacoes.entrega")).toBe(
      "segunda",
    );
  });
  it("nega todas as operações antes de acessar credenciais", async () => {
    const s = setup();
    s.authorize.mockRejectedValue(new Error("negado"));
    await expect(s.service.metadata()).rejects.toThrow("negado");
    await expect(
      s.service.execute({ acao: "salvar", senha: "ficticia", revisao: null }),
    ).rejects.toThrow("negado");
    expect(s.repository.read).not.toHaveBeenCalled();
    expect(s.validate).not.toHaveBeenCalled();
  });
  it("cria validada sem revelar envelope e exige ativação explícita", async () => {
    const s = setup();
    const result = await s.service.execute({
      acao: "salvar",
      senha: "ficticia",
      revisao: null,
    });
    expect(result).toMatchObject({ versao: 1, status: "VALIDA", ativa: false });
    expect(result).toHaveProperty("responsavelNome", "Maria Silva");
    expect(result).not.toHaveProperty("responsavelId");
    expect(JSON.stringify(result)).not.toMatch(
      /ficticia|ciphertext|wrappedDek/,
    );
    expect(await s.service.resolve("legada", "notificacoes.entrega")).toBe(
      "legada",
    );
    await s.service.execute({ acao: "ativar", revisao: 1, confirmada: true });
    expect(await s.service.resolve("legada", "notificacoes.entrega")).toBe(
      "ficticia",
    );
  });
  it("preserva a senha ao recusar substituição e bloqueia somente autenticação definitiva", async () => {
    const s = setup();
    await s.service.execute({
      acao: "salvar",
      senha: "original",
      revisao: null,
    });
    await s.service.execute({ acao: "ativar", revisao: 1, confirmada: true });
    s.validate.mockResolvedValue("INVALIDA");
    await expect(
      s.service.execute({ acao: "salvar", senha: "recusada", revisao: 2 }),
    ).rejects.toThrow();
    expect(await s.service.resolve("legada", "notificacoes.entrega")).toBe(
      "original",
    );
    await s.service.execute({ acao: "revalidar", revisao: 2 });
    await expect(
      s.service.resolve("legada", "notificacoes.entrega"),
    ).rejects.toThrow();
    s.validate.mockResolvedValue("INCONCLUSIVA");
    await s.service.execute({ acao: "revalidar", revisao: 3 });
    expect(s.record()?.status).toBe("INVALIDA");
    s.validate.mockResolvedValue("VALIDA");
    await s.service.execute({ acao: "revalidar", revisao: 3 });
    expect(await s.service.resolve("legada", "notificacoes.entrega")).toBe(
      "original",
    );
  });
  it("substitui o envelope, preserva ativação e rejeita edição desatualizada", async () => {
    const s = setup();
    await s.service.execute({
      acao: "salvar",
      senha: "original",
      revisao: null,
    });
    const old = s.record()!.envelope;
    await s.service.execute({ acao: "salvar", senha: "nova", revisao: 1 });
    expect(s.record()!.envelope).not.toEqual(old);
    expect(s.record()!.versao).toBe(2);
    await expect(
      s.service.execute({ acao: "salvar", senha: "atrasada", revisao: 1 }),
    ).rejects.toThrow();
    expect(s.validate).toHaveBeenCalledTimes(2);
  });
});
