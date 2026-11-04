import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { SECRETS_ACCESS } from "./secrets.access";
import { SecretCrypto, type SecretEnvelope } from "./secrets.crypto";

export const SMTP_SECRET_KEY = "notificacoes.smtp.senha";
export type Validation = "VALIDA" | "INVALIDA" | "INCONCLUSIVA";
export type ManagedSecret = {
  id: string;
  envelope: SecretEnvelope;
  versao: number;
  revisao: number;
  status: "VALIDA" | "INVALIDA";
  ativa: boolean;
  createdAt: Date;
  updatedAt: Date;
  validatedAt: Date;
  responsavelId: string;
};
export interface SmtpSecretRepository {
  responsibleName(id: string): Promise<string>;
  read(): Promise<ManagedSecret | null>;
  save(
    record: ManagedSecret,
    expected: number | null,
    requestId: string,
  ): Promise<void>;
}
export class SmtpSecretError extends Error {
  constructor(
    public readonly code: "INVALID" | "CONFLICT" | "UNAVAILABLE" | "VALIDATION",
  ) {
    super(
      {
        INVALID: "Operação inválida.",
        CONFLICT: "O registro mudou. Atualize a tela.",
        UNAVAILABLE: "Credencial SMTP indisponível.",
        VALIDATION:
          "Não foi possível validar a senha SMTP. A senha atual foi preservada.",
      }[code],
    );
  }
}
const inputSchema = z.discriminatedUnion("acao", [
  z
    .object({
      acao: z.literal("salvar"),
      revisao: z.number().int().positive().nullable(),
      senha: z.string().min(1).max(4096),
    })
    .strict(),
  z
    .object({
      acao: z.literal("revalidar"),
      revisao: z.number().int().positive(),
    })
    .strict(),
  z
    .object({
      acao: z.literal("ativar"),
      revisao: z.number().int().positive(),
      confirmada: z.literal(true),
    })
    .strict(),
]);
export class SmtpSecretService {
  constructor(
    private readonly repository: SmtpSecretRepository,
    private readonly crypto: SecretCrypto,
    private readonly authorize: () => Promise<{ id: string }>,
    private readonly validate: (value: string) => Promise<Validation>,
  ) {}
  async metadata() {
    await this.authorize();
    return this.present(await this.repository.read());
  }
  async execute(input: unknown) {
    const actor = await this.authorize();
    const parsed = inputSchema.safeParse(input);
    if (!parsed.success) throw new SmtpSecretError("INVALID");
    const data = parsed.data;
    try {
      const current = await this.repository.read();
      if ((current?.revisao ?? null) !== data.revisao)
        throw new SmtpSecretError("CONFLICT");
      const now = new Date();
      let next: ManagedSecret;
      if (data.acao === "salvar") {
        if ((await this.validate(data.senha)) !== "VALIDA")
          throw new SmtpSecretError("VALIDATION");
        const id = current?.id ?? randomUUID();
        next = {
          id,
          envelope: this.crypto.encrypt(
            { id, chave: SMTP_SECRET_KEY },
            data.senha,
          ),
          versao: (current?.versao ?? 0) + 1,
          revisao: (current?.revisao ?? 0) + 1,
          status: "VALIDA",
          ativa: current?.ativa ?? false,
          createdAt: current?.createdAt ?? now,
          updatedAt: now,
          validatedAt: now,
          responsavelId: actor.id,
        };
      } else {
        if (!current) throw new SmtpSecretError("INVALID");
        next = {
          ...current,
          revisao: current.revisao + 1,
          updatedAt: now,
          responsavelId: actor.id,
        };
        if (data.acao === "ativar") {
          if (current.status !== "VALIDA") throw new SmtpSecretError("INVALID");
          next.ativa = true;
        } else {
          const result = await this.validate(
            this.crypto.decrypt(
              { id: current.id, chave: SMTP_SECRET_KEY },
              current.envelope,
            ),
          );
          if (result === "INCONCLUSIVA")
            return { ...(await this.present(current)), resultado: result };
          next.status = result;
          next.validatedAt = now;
        }
      }
      // External SMTP verification has finished before opening any transaction.
      const result = await this.present(next);
      await this.repository.save(next, data.revisao, randomUUID());
      return result;
    } catch (error) {
      if (error instanceof SmtpSecretError) throw error;
      throw new SmtpSecretError("UNAVAILABLE");
    }
  }
  /** Internal delivery consumer only; never expose through administrative routes. */
  async resolve(legacy: string, consumer: string) {
    return (await this.prepare(legacy, consumer)).pass;
  }
  async prepare(legacy: string, consumer: string) {
    if (
      !SECRETS_ACCESS.find(
        (item) => item.chave === SMTP_SECRET_KEY,
      )?.leitores.includes(consumer)
    )
      throw new SmtpSecretError("UNAVAILABLE");
    try {
      const current = await this.repository.read();
      if (!current?.ativa) {
        if (!legacy) throw new SmtpSecretError("UNAVAILABLE");
        return { pass: legacy, smtpRevisao: current?.revisao ?? null };
      }
      if (current.status !== "VALIDA") throw new SmtpSecretError("UNAVAILABLE");
      return {
        pass: this.crypto.decrypt(
          { id: current.id, chave: SMTP_SECRET_KEY },
          current.envelope,
        ),
        smtpRevisao: current.revisao,
      };
    } catch {
      throw new SmtpSecretError("UNAVAILABLE");
    }
  }
  private async present(record: ManagedSecret | null) {
    if (!record) return null;
    return {
      nome: "Senha SMTP",
      tipo: "SMTP",
      versao: record.versao,
      revisao: record.revisao,
      status: record.status,
      ativa: record.ativa,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
      validatedAt: record.validatedAt,
      responsavelNome: await this.repository.responsibleName(
        record.responsavelId,
      ),
    };
  }
}
