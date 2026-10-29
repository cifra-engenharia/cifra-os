import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import { configuracaoEntrega } from "@/modules/admin/notificacoes/entregas.config";
import { contadoresVazios } from "@/modules/admin/notificacoes/entregas.service";
import { createEntregaRuntime } from "@/modules/admin/notificacoes/entregas.runtime";
import { createAdminLogger } from "@/modules/admin/logging";

export const runtime = "nodejs";
export const maxDuration = 25;
export const dynamic = "force-dynamic";

async function corpoVazio(request: Request) {
  const length = request.headers.get("content-length");
  if (length && length !== "0") return false;
  if (!request.body) return true;
  const reader = request.body.getReader();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    // Node can expose an empty POST as a stream. Never buffer a caller payload.
    return await Promise.race([
      reader.read().then((result) => result.done === true),
      new Promise<false>((resolve) => {
        timer = setTimeout(() => resolve(false), 1000);
      }),
    ]);
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
    void reader.cancel().catch(() => {});
  }
}

export async function POST(request: Request) {
  const correlationId = randomUUID();
  const logger = createAdminLogger("notificacoes.processar", correlationId);
  logger.log("INFO", "started");
  const response = (
    status: number,
    counters = contadoresVazios(),
    context?: unknown,
  ) => {
    logger.log(
      status < 400 ? "INFO" : status < 500 ? "WARN" : "ERROR",
      status < 400 ? "completed" : "failed",
      status,
      context,
    );
    return Response.json(
      { ...counters, correlationId },
      {
        status,
        headers: {
          "Cache-Control": "private, no-store",
          "X-Correlation-ID": correlationId,
        },
      },
    );
  };
  const secret = process.env.NOTIFICACOES_PROCESSAMENTO_SECRET;
  if (!secret || !/^[A-Za-z0-9_-]{32,256}$/.test(secret)) return response(503);
  const authorization = request.headers.get("authorization") ?? "";
  const digest = (value: string) => createHash("sha256").update(value).digest();
  if (!timingSafeEqual(digest(authorization), digest(`Bearer ${secret}`)))
    return response(401);
  // No producer payload, selectors or recipient overrides cross this boundary.
  if (new URL(request.url).search || !(await corpoVazio(request)))
    return response(400);
  let stage = "configuracao";
  try {
    const config = configuracaoEntrega();
    if (!config.habilitado) return response(200);
    stage = "runtime";
    const service = await createEntregaRuntime(config);
    stage = "processamento";
    return response(200, await service.processar());
  } catch (error) {
    return response(503, undefined, { stage, error });
  }
}
