import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { requirePermission } from "@/modules/auth/authorization/authorization.server";
import { AuthorizationError } from "@/modules/auth/authorization/authorization.errors";

import { createAdminCorrelation } from "./correlation";

export async function requireAdminPagePermission(
  permission: string,
  operation: string,
) {
  await headers();
  const correlation = createAdminCorrelation(operation);
  try {
    await requirePermission(permission);
    correlation.log("completed");
  } catch (error) {
    correlation.failure(error);
    if (error instanceof AuthorizationError && error.code === "ACCESS_DENIED") {
      redirect("/administracao/acesso-negado");
    }
    throw error;
  }
}
