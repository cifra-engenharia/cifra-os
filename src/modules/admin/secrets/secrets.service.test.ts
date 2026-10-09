import { randomBytes, randomUUID } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SecretCrypto } from "./secrets.crypto";
import { EnvironmentSecretKeyProvider } from "./secrets.keys";
import { SecretService } from "./secrets.service";
import type { SecretRepository, SecretRecord } from "./secrets.repository";

function setup() {
  let record: SecretRecord | null = null;
  const repository: SecretRepository = {
    findByKey: vi.fn(async () => record),
    create: vi.fn(async (input) => {
      record = input.record;
    }),
  };
  const crypto = new SecretCrypto(
    new EnvironmentSecretKeyProvider({
      SECRETS_ACTIVE_KEY_VERSION: "v1",
      SECRETS_MASTER_KEYS: JSON.stringify({
        v1: randomBytes(32).toString("base64"),
      }),
    }),
  );
  const service = new SecretService(
    [
      {
        chave: "teste.credencial",
        leitores: ["entrega"],
        escritores: ["provisionamento"],
      },
    ],
    repository,
    crypto,
  );
  return { service, repository, crypto };
}
const context = { usuarioId: null, requestId: randomUUID() };
afterEach(() => vi.restoreAllMocks());

describe("autorização e sanitização de secrets", () => {
  it("autoriza escrita e leitura internas sem retornar envelope na criação", async () => {
    const { service, repository } = setup();
    const value = "token-ficticio-sensivel";
    const created = await service.create(
      "teste.credencial",
      value,
      "provisionamento",
      context,
    );
    expect(created).toEqual({
      id: expect.any(String),
      chave: "teste.credencial",
    });
    expect(repository.create).toHaveBeenCalledWith({
      record: expect.objectContaining({
        id: created.id,
        chave: created.chave,
        keyVersion: "v1",
      }),
      context,
    });
    expect(
      JSON.stringify(vi.mocked(repository.create).mock.calls),
    ).not.toContain(value);
    expect(await service.get("teste.credencial", "entrega")).toBe(value);
  });

  it.each(["desconhecido", "provisionamento", "__proto__", "toString"])(
    "nega leitura de %s antes de acessar banco e criptografia",
    async (consumer) => {
      const { service, repository, crypto } = setup();
      const decrypt = vi.spyOn(crypto, "decrypt");
      await expect(service.get("teste.credencial", consumer)).rejects.toThrow(
        "Acesso ao secret negado.",
      );
      expect(repository.findByKey).not.toHaveBeenCalled();
      expect(decrypt).not.toHaveBeenCalled();
    },
  );

  it("nega chave não declarada e escrita sem permissão antes da criptografia", async () => {
    const { service, repository, crypto } = setup();
    const encrypt = vi.spyOn(crypto, "encrypt");
    await expect(service.get("teste.outro", "entrega")).rejects.toThrow(
      "Acesso ao secret negado.",
    );
    await expect(
      service.create("teste.credencial", "ficticio", "entrega", context),
    ).rejects.toThrow("Acesso ao secret negado.");
    expect(encrypt).not.toHaveBeenCalled();
    expect(repository.create).not.toHaveBeenCalled();
  });

  it("sanitiza falhas de persistência e não registra valores em logs", async () => {
    const { service, repository } = setup();
    const spies = [
      vi.spyOn(console, "log"),
      vi.spyOn(console, "error"),
      vi.spyOn(console, "warn"),
    ];
    vi.mocked(repository.create).mockRejectedValue(
      new Error("token-ficticio-sensivel"),
    );
    let failure: unknown;
    try {
      await service.create(
        "teste.credencial",
        "token-ficticio-sensivel",
        "provisionamento",
        context,
      );
    } catch (error) {
      failure = error;
    }
    expect(String(failure)).toBe("SecretError: Secret indisponível.");
    expect(failure).not.toHaveProperty("cause");
    vi.mocked(repository.findByKey).mockRejectedValue(
      new Error("raw database value"),
    );
    await expect(service.get("teste.credencial", "entrega")).rejects.toThrow(
      "Secret indisponível.",
    );
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
  });

  it("nega catálogo vazio, registro ausente e contexto inválido", async () => {
    const { service, repository, crypto } = setup();
    const empty = new SecretService([], repository, crypto);
    await expect(empty.get("teste.credencial", "entrega")).rejects.toThrow(
      "Acesso ao secret negado.",
    );
    await expect(service.get("teste.credencial", "entrega")).rejects.toThrow(
      "Secret indisponível.",
    );
    await expect(
      service.create("teste.credencial", "ficticio", "provisionamento", {
        ...context,
        requestId: "ficticio",
      }),
    ).rejects.toThrow("Operação de secret inválida.");
    expect(repository.create).not.toHaveBeenCalled();
  });

  it("rejeita contexto com texto sensível e conteúdo acima do limite antes da criptografia", async () => {
    const { service, repository, crypto } = setup();
    const encrypt = vi.spyOn(crypto, "encrypt");
    await expect(
      service.create("teste.credencial", "ficticio", "provisionamento", {
        usuarioId: "credencial-ficticia-sensivel",
        requestId: "chave-ficticia",
      }),
    ).rejects.toThrow("Operação de secret inválida.");
    await expect(
      service.create(
        "teste.credencial",
        "á".repeat(32_769),
        "provisionamento",
        context,
      ),
    ).rejects.toThrow("Operação de secret inválida.");
    expect(encrypt).not.toHaveBeenCalled();
    expect(repository.create).not.toHaveBeenCalled();
  });
});
