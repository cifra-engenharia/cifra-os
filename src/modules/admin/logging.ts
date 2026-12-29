import "server-only";

export type AdminLogLevel = "INFO" | "WARN" | "ERROR" | "CRITICAL";
export type AdminLogOutcome = "started" | "completed" | "failed";

const OPERATIONS = new Set([
  "enderecos.buscar",
  "enderecos.gravar",
  "notificacoes.entregas.list",
  "notificacoes.entregas.detail",
  "notificacoes.entregas.reenviar",
  "notificacoes.entregas.entrada",
  "notificacoes.entregas.page",
  "reconciliacao.list",
  "reconciliacao.inspect",
  "reconciliacao.execute",
  "secrets.metadata",
  "secrets.update",
  "secrets.page",
  "usuarios.list",
  "usuarios.ultimo-login",
  "usuarios.detail",
  "usuarios.redefinir-senha",
  "usuarios.create",
  "usuarios.page",
  "usuarios.perfis.read",
  "usuarios.perfis.preview",
  "usuarios.perfis.save",
  "usuarios.status.read",
  "usuarios.status.save",
  "usuarios.telefone-funcional.save",
  "configuracoes.list",
  "configuracoes.update",
  "configuracoes.page",
  "dashboard.page",
  "dashboard.read",
  "perfis.page",
  "pendencias.page",
  "pendencias.list",
  "pendencias.detail",
  "pendencias.update",
  "pendencias.responsaveis",
  "auditoria.page",
  "auditoria.list",
  "auditoria.detail",
  "auditoria.export",
  "portais.historico",
  "notificacoes.list",
  "notificacoes.count",
  "notificacoes.update",
  "notificacoes.processar",
  "notificacoes.cadastro",
]);
const LEVELS = new Set<AdminLogLevel>(["INFO", "WARN", "ERROR", "CRITICAL"]);
const OUTCOMES = new Set<AdminLogOutcome>(["started", "completed", "failed"]);
const CONTAINERS = ["context", "details", "items", "error", "cause"] as const;
const DELIVERY_STAGES = new Set(["configuracao", "runtime", "processamento"]);
const DIAGNOSTIC_CODES = new Set([
  "ENOENT",
  "MODULE_NOT_FOUND",
  "ERR_MODULE_NOT_FOUND",
  "ECONNREFUSED",
  "ENOTFOUND",
  "ETIMEDOUT",
  "SELF_SIGNED_CERT_IN_CHAIN",
  "CERT_HAS_EXPIRED",
  "UNABLE_TO_VERIFY_LEAF_SIGNATURE",
  "P1000",
  "P1001",
  "P1010",
  "P2028",
]);
const nativeStackGetter = Object.getOwnPropertyDescriptor(
  new Error(),
  "stack",
)?.get;

// Only own data properties: getters/toJSON never run while projecting a payload.
function ownValue(value: object, key: string): unknown {
  const descriptor = Object.getOwnPropertyDescriptor(value, key);
  return descriptor && "value" in descriptor ? descriptor.value : undefined;
}

/** Preserve a known technical code only; never carry the original provider error. */
export function getAdminDiagnosticCode(error: unknown): string | undefined {
  try {
    if (!error || typeof error !== "object") return undefined;
    const code = ownValue(error, "code");
    return typeof code === "string" && DIAGNOSTIC_CODES.has(code)
      ? code
      : undefined;
  } catch {
    return undefined;
  }
}

function ownErrorStack(error: Error): unknown {
  const descriptor = Object.getOwnPropertyDescriptor(error, "stack");
  if (descriptor && "value" in descriptor) return descriptor.value;
  // Node 22 exposes stack via a native accessor. Reject user-defined getters.
  return nativeStackGetter && descriptor?.get === nativeStackGetter
    ? nativeStackGetter.call(error)
    : undefined;
}

function sanitizeContext(
  input: unknown,
  includeStack: boolean,
  deliveryDiagnostics: boolean,
): unknown {
  const seen = new WeakSet<object>();
  const visit = (value: unknown, depth: number): unknown => {
    if (!value || typeof value !== "object" || depth > 5 || seen.has(value))
      return undefined;
    seen.add(value);
    if (Array.isArray(value)) {
      const result = Array.from(
        { length: Math.min(value.length, 25) },
        (_, index) => visit(ownValue(value, String(index)), depth + 1),
      ).filter((item) => item !== undefined);
      seen.delete(value);
      return result;
    }
    const result: Record<string, unknown> = {};
    if (value instanceof Error) {
      result.type =
        value instanceof SyntaxError
          ? "SyntaxError"
          : value instanceof TypeError
            ? "TypeError"
            : "Error";
      if (deliveryDiagnostics) {
        const code = getAdminDiagnosticCode(value);
        if (code !== undefined) result.code = code;
      }
      if (includeStack) {
        const stack = ownErrorStack(value);
        if (typeof stack === "string") {
          // Never emit messages, function names, URLs or filesystem paths.
          result.stack = stack
            .slice(0, 8192)
            .split("\n")
            .slice(1, 21)
            .flatMap((frame) => {
              const position = /^\s+at .+:(\d{1,7}):(\d{1,7})\)?$/.exec(frame);
              return position
                ? [{ line: Number(position[1]), column: Number(position[2]) }]
                : [];
            });
        }
      }
    }
    if (deliveryDiagnostics) {
      const stage = ownValue(value, "stage");
      if (typeof stage === "string" && DELIVERY_STAGES.has(stage))
        result.stage = stage;
    }
    for (const key of ["cpf", "email"] as const) {
      if (ownValue(value, key) !== undefined) {
        result[key] = key === "cpf" ? "***.***.***-**" : "[EMAIL_MASCARADO]";
      }
    }
    for (const key of ["status", "count", "durationMs"] as const) {
      const scalar = ownValue(value, key);
      if (
        typeof scalar === "number" &&
        Number.isSafeInteger(scalar) &&
        scalar >= 0
      )
        result[key] = scalar;
    }
    for (const key of CONTAINERS) {
      const child = visit(ownValue(value, key), depth + 1);
      if (child !== undefined) result[key] = child;
    }
    seen.delete(value);
    return result;
  };
  try {
    return visit(input, 0);
  } catch {
    // Uninspectable objects (e.g. a revoked Proxy) must not break the operation.
    return undefined;
  }
}

// correlationId comes only from the operation's server-side ID factory.
export function createAdminLogger(operation: string, correlationId: string) {
  return {
    log(
      level: AdminLogLevel,
      outcome: AdminLogOutcome,
      status?: number,
      context?: unknown,
    ) {
      const sanitized = sanitizeContext(
        context,
        process.env.NODE_ENV === "development" &&
          process.env.ADMIN_LOG_STACK_TRACES === "true",
        operation === "notificacoes.processar",
      );
      console.info(
        JSON.stringify({
          timestamp: new Date().toISOString(),
          event: "admin.operation",
          operation: OPERATIONS.has(operation) ? operation : "unknown",
          correlationId,
          level: LEVELS.has(level) ? level : "ERROR",
          outcome: OUTCOMES.has(outcome) ? outcome : "failed",
          ...(typeof status === "number" &&
          Number.isInteger(status) &&
          status >= 100 &&
          status <= 599
            ? { status }
            : {}),
          ...(sanitized === undefined ? {} : { context: sanitized }),
        }),
      );
    },
  };
}
