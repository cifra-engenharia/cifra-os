import { headers } from "next/headers";

import { requirePermission } from "@/modules/auth/authorization/authorization.server";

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
    throw error;
  }
}
