import { randomUUID } from "node:crypto";

import {
  privateApiError,
  privateApiJson,
} from "@/core/http/private-api-response";

export function createAdminCorrelation(
  operation: string,
  idFactory: () => string = randomUUID,
) {
  const correlationId = idFactory();
  const log = (
    outcome: "started" | "completed" | "failed",
    status?: number,
  ) => {
    console.info(
      JSON.stringify({
        event: "admin.operation",
        operation,
        outcome,
        correlationId,
        ...(status === undefined ? {} : { status }),
      }),
    );
  };
  log("started");

  const headers = (init?: ResponseInit) => {
    const result = new Headers(init?.headers);
    result.set("X-Correlation-ID", correlationId);
    return result;
  };

  return {
    correlationId,
    log,
    json<T>(data: T, init?: ResponseInit) {
      log("completed", init?.status ?? 200);
      return privateApiJson(data, { ...init, headers: headers(init) });
    },
    error(mensagem: string, status: number) {
      log("failed", status);
      return privateApiJson(
        { mensagem, correlationId },
        { status, headers: headers() },
      );
    },
    privateError(error: unknown) {
      const response = privateApiError(error, correlationId);
      log("failed", response.status);
      return response;
    },
  };
}
