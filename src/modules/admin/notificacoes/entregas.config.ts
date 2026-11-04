import "server-only";
import { z } from "zod";

type Environment = Record<string, string | undefined>;
export type PoliticaRetry = {
  maxTentativas: number;
  intervalosMinutos: number[];
};
const invalid = () => new Error("Configuração de notificações inválida.");

export function politicaRetry(env: Environment = process.env): PoliticaRetry {
  const maxTentativas = Number(env.NOTIFICACOES_MAX_TENTATIVAS ?? "3");
  const raw =
    env.NOTIFICACOES_RETRY_MINUTOS ??
    [5, 15].slice(0, maxTentativas - 1).join(",");
  const intervalosMinutos = raw === "" ? [] : raw.split(",").map(Number);
  if (
    !Number.isInteger(maxTentativas) ||
    maxTentativas < 1 ||
    maxTentativas > 3 ||
    intervalosMinutos.length !== maxTentativas - 1 ||
    intervalosMinutos.some(
      (n, i) =>
        !Number.isInteger(n) ||
        n < 5 ||
        n > 60 ||
        (i > 0 && n <= intervalosMinutos[i - 1]),
    )
  )
    throw invalid();
  return { maxTentativas, intervalosMinutos };
}

export function configuracaoEntrega(env: Environment = process.env) {
  if (
    env.NOTIFICACOES_EMAIL_ATIVO === undefined ||
    env.NOTIFICACOES_EMAIL_ATIVO === "false"
  )
    return { habilitado: false as const };
  if (env.NOTIFICACOES_EMAIL_ATIVO !== "true") throw invalid();
  const parsed = z
    .object({
      host: z.hostname(),
      user: z.email(),
      // Source selection is checked against persisted activation before each attempt.
      pass: z.string().default(""),
      from: z.email(),
      segredo: z
        .string()
        .min(32)
        .max(256)
        .regex(/^[A-Za-z0-9_-]+$/),
    })
    .safeParse({
      host: env.NOTIFICACOES_SMTP_HOST,
      user: env.NOTIFICACOES_SMTP_USER,
      pass: env.NOTIFICACOES_SMTP_PASS,
      from: env.NOTIFICACOES_SMTP_FROM ?? env.NOTIFICACOES_SMTP_USER,
      segredo: env.NOTIFICACOES_PROCESSAMENTO_SECRET,
    });
  if (!parsed.success) throw invalid();
  politicaRetry(env);
  return { habilitado: true as const, ...parsed.data };
}
