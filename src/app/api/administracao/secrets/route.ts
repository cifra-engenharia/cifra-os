import { createAdminCorrelation } from "@/modules/admin/correlation";
import { getAppUrl } from "@/core/config/env-server";
import { createSmtpSecretRuntime } from "@/modules/admin/secrets/smtp-secret.runtime";
import { SmtpSecretError } from "@/modules/admin/secrets/smtp-secret.service";
import { requirePermission } from "@/modules/auth/authorization/authorization.server";

export async function GET() {
  const correlation = createAdminCorrelation("secrets.metadata");
  try {
    return correlation.json(await createSmtpSecretRuntime().metadata());
  } catch (error) {
    return correlation.privateError(error);
  }
}
export async function POST(request: Request) {
  const correlation = createAdminCorrelation("secrets.update");
  try {
    await requirePermission("admin.secrets.gerenciar");
    // Compare against the configured public origin, not Next's internal URL
    // or untrusted forwarding headers behind the application gateway.
    if (request.headers.get("origin") !== new URL(getAppUrl()).origin)
      return correlation.error("Origem inválida.", 403);
    if (!request.headers.get("content-type")?.startsWith("application/json"))
      return correlation.error("Formato inválido.", 415);
    // Bound streaming input before JSON parsing; do not trust Content-Length.
    const reader = request.body?.getReader();
    if (!reader) return correlation.error("Operação inválida.", 400);
    const chunks: Uint8Array[] = [];
    let size = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > 24_000) {
          await reader.cancel();
          return correlation.error("Requisição muito grande.", 413);
        }
        chunks.push(value);
      }
    } finally {
      reader.releaseLock();
    }
    let input: unknown;
    try {
      input = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    } catch {
      return correlation.error("Operação inválida.", 400);
    }
    return correlation.json(await createSmtpSecretRuntime().execute(input));
  } catch (error) {
    if (error instanceof SmtpSecretError)
      return correlation.error(
        error.message,
        error.code === "CONFLICT"
          ? 409
          : error.code === "UNAVAILABLE"
            ? 503
            : 400,
      );
    return correlation.privateError(error);
  }
}
