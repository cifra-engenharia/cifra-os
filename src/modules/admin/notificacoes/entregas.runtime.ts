import "server-only";
import { getAppUrl } from "@/core/config/env-server";
import { createAdminLogger } from "../logging";
import { configuracaoEntrega } from "./entregas.config";
import {
  contadoresVazios,
  EntregaNotificacaoService,
} from "./entregas.service";

export async function processarCadastro(eventoId: string) {
  const logger = createAdminLogger("notificacoes.cadastro", eventoId);
  const inicio = performance.now();
  const tempo = () => Math.round(performance.now() - inicio);
  logger.log("INFO", "started");
  try {
    const config = configuracaoEntrega();
    if (!config.habilitado) {
      logger.log("WARN", "failed");
      return;
    }
    const service = await createEntregaRuntime(config);
    const result = await service.processarCadastro(eventoId);
    const context = { count: result.enviadas, durationMs: tempo() };
    if (result.falhas || result.reagendadas)
      logger.log("WARN", "failed", undefined, context);
    else logger.log("INFO", "completed", undefined, context);
  } catch {
    // No direct resend. The periodic worker reconciles the persisted attempts.
    logger.log("ERROR", "failed", undefined, { durationMs: tempo() });
  }
}

/** Internal producers with their own transaction call this only AFTER commit. */
export async function processarEvento(eventoId: string) {
  const config = configuracaoEntrega();
  if (!config.habilitado) return contadoresVazios();
  return (await createEntregaRuntime(config)).processarEvento(eventoId);
}

export async function createEntregaRuntime(
  config: Extract<ReturnType<typeof configuracaoEntrega>, { habilitado: true }>,
) {
  const appUrl = getAppUrl();
  // Lazy composition keeps disabled/misconfigured processing away from the database.
  const [
    { prisma },
    { PrismaEntregaRepository },
    { NodemailerEmailTransport },
    { createSmtpSecretRuntime },
  ] = await Promise.all([
    import("@/core/database/prisma"),
    import("./entregas.repository"),
    import("./entregas.smtp"),
    import("../secrets/smtp-secret.runtime"),
  ]);
  const preparar = async () => {
    const { pass, smtpRevisao } = await createSmtpSecretRuntime().prepare(
      config.pass,
      "notificacoes.entrega",
    );
    const transport = new NodemailerEmailTransport({ ...config, pass }, appUrl);
    return { enviar: transport.enviar.bind(transport), smtpRevisao };
  };
  return new EntregaNotificacaoService(new PrismaEntregaRepository(prisma), {
    preparar,
    enviar: async (item) => (await preparar()).enviar(item),
  });
}
