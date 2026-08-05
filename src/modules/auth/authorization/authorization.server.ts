import "server-only";

import { createAuthorizationRuntime } from "./runtime";
import type { AuthenticatedUser } from "./authorization.service";

export async function requireAuthenticatedUser(): Promise<AuthenticatedUser> {
  const { authorization } = await createAuthorizationRuntime();
  return authorization.requireAuthenticatedUser();
}

export async function requireAdmin(): Promise<AuthenticatedUser> {
  const { authorization } = await createAuthorizationRuntime();
  return authorization.requireAdmin();
}

export async function hasPermission(permission: string): Promise<boolean> {
  const { authorization } = await createAuthorizationRuntime();
  return authorization.hasPermission(permission);
}

export async function requirePermission(
  permission: string,
): Promise<AuthenticatedUser> {
  const { authorization } = await createAuthorizationRuntime();
  return authorization.requirePermission(permission);
}

export async function hasAnyPermission(
  permissions: readonly string[],
): Promise<boolean> {
  const { authorization } = await createAuthorizationRuntime();
  return authorization.hasAnyPermission(permissions);
}

export async function hasAllPermissions(
  permissions: readonly string[],
): Promise<boolean> {
  const { authorization } = await createAuthorizationRuntime();
  return authorization.hasAllPermissions(permissions);
}

export async function requireAnyPermission(
  permissions: readonly string[],
): Promise<AuthenticatedUser> {
  const { authorization } = await createAuthorizationRuntime();
  return authorization.requireAnyPermission(permissions);
}

export async function requireAllPermissions(
  permissions: readonly string[],
): Promise<AuthenticatedUser> {
  const { authorization } = await createAuthorizationRuntime();
  return authorization.requireAllPermissions(permissions);
}
