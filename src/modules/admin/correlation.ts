import { randomUUID } from "node:crypto";
import { z } from "zod";

import { AuthorizationError } from "@/modules/auth/authorization/authorization.errors";

import {
  privateApiError,
  privateApiJson,
} from "@/core/http/private-api-response";

import { ConfiguracaoError } from "./configuracoes/configuracoes.errors";
import {
  createAdminLogger,
  type AdminLogLevel,
  type AdminLogOutcome,
} from "./logging";

function failureLevel(error: unknown): AdminLogLevel {
  if (error instanceof AuthorizationError) {
    return error.code === "AUTHORIZATION_UNAVAILABLE" ? "ERROR" : "WARN";
  }
  return error instanceof ConfiguracaoError ||
    error instanceof z.ZodError ||
    error instanceof SyntaxError
    ? "WARN"
    : "ERROR";
}

export function createAdminCorrelation(
  operation: string,
  idFactory: () => string = randomUUID,
) {
  const correlationId = idFactory();
  const logger = createAdminLogger(operation, correlationId);
  const log = (outcome: AdminLogOutcome, status?: number) => {
    logger.log(
      outcome === "failed"
        ? status !== undefined && status < 500
          ? "WARN"
          : "ERROR"
        : "INFO",
      outcome,
      status,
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
    failure(error: unknown, status?: number) {
      logger.log(failureLevel(error), "failed", status, { error });
    },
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
      logger.log(failureLevel(error), "failed", response.status, { error });
      return response;
    },
  };
}
