import { TipoUsuario } from "@/generated/prisma/client";

import { permissionsDuringIncorporation } from "../incorporacao/incorporacao";
import type { SessionAccessResult } from "../session/session-access.service";
import { AuthorizationError } from "./authorization.errors";
import type { AuthorizationRepository } from "./authorization.repository";

export type AuthenticatedUser = Extract<
  SessionAccessResult,
  { status: "AUTORIZADO" }
>;

export interface AuthenticatedUserLoader {
  execute(): Promise<SessionAccessResult>;
}

type PermissionMode = "ANY" | "ALL";

export class AuthorizationService {
  constructor(
    private readonly authenticatedUserLoader: AuthenticatedUserLoader,
    private readonly repository: AuthorizationRepository,
  ) {}

  async requireAuthenticatedUser(): Promise<AuthenticatedUser> {
    const access = await this.authenticatedUserLoader.execute();

    if (access.status === "NAO_AUTENTICADO") {
      throw new AuthorizationError("AUTHENTICATION_REQUIRED");
    }

    if (access.status !== "AUTORIZADO") {
      throw new AuthorizationError("ACCESS_DENIED");
    }

    return access;
  }

  async requireAdmin(): Promise<AuthenticatedUser> {
    const user = await this.requireAuthenticatedUser();

    if (user.tipoUsuario !== TipoUsuario.ADMIN) {
      throw new AuthorizationError("ACCESS_DENIED");
    }

    return user;
  }

  async resolveEffectivePermissions(
    user: AuthenticatedUser,
  ): Promise<ReadonlySet<string>> {
    if (user.tipoUsuario === TipoUsuario.ADMIN) {
      return new Set(["*"]);
    }

    try {
      const permissions = await this.repository.findEffectivePermissionCodes(
        user.usuarioId,
      );

      return new Set(
        user.incorporacao ? permissionsDuringIncorporation(permissions) : permissions,
      );
    } catch {
      throw new AuthorizationError("AUTHORIZATION_UNAVAILABLE");
    }
  }

  async hasPermission(permission: string): Promise<boolean> {
    return this.hasPermissions([permission], "ALL");
  }

  async hasAnyPermission(permissions: readonly string[]): Promise<boolean> {
    return this.hasPermissions(permissions, "ANY");
  }

  async hasAllPermissions(permissions: readonly string[]): Promise<boolean> {
    return this.hasPermissions(permissions, "ALL");
  }

  async requirePermission(permission: string): Promise<AuthenticatedUser> {
    return this.requirePermissions([permission], "ALL");
  }

  async requireAnyPermission(
    permissions: readonly string[],
  ): Promise<AuthenticatedUser> {
    return this.requirePermissions(permissions, "ANY");
  }

  async requireAllPermissions(
    permissions: readonly string[],
  ): Promise<AuthenticatedUser> {
    return this.requirePermissions(permissions, "ALL");
  }

  private async hasPermissions(
    permissions: readonly string[],
    mode: PermissionMode,
  ): Promise<boolean> {
    try {
      const user = await this.requireAuthenticatedUser();
      return await this.userHasPermissions(user, permissions, mode);
    } catch (error) {
      if (error instanceof AuthorizationError) {
        return false;
      }

      throw error;
    }
  }

  private async requirePermissions(
    permissions: readonly string[],
    mode: PermissionMode,
  ): Promise<AuthenticatedUser> {
    const user = await this.requireAuthenticatedUser();
    const authorized = await this.userHasPermissions(user, permissions, mode);

    if (!authorized) {
      throw new AuthorizationError("ACCESS_DENIED");
    }

    return user;
  }

  private async userHasPermissions(
    user: AuthenticatedUser,
    permissions: readonly string[],
    mode: PermissionMode,
  ): Promise<boolean> {
    const requiredPermissions = normalizeRequiredPermissions(permissions);

    if (requiredPermissions.length === 0) {
      return false;
    }

    if (user.tipoUsuario === TipoUsuario.ADMIN) {
      return true;
    }

    const effectivePermissions = await this.resolveEffectivePermissions(user);

    if (mode === "ANY") {
      return requiredPermissions.some((permission) =>
        effectivePermissions.has(permission),
      );
    }

    return requiredPermissions.every((permission) =>
      effectivePermissions.has(permission),
    );
  }
}

function normalizeRequiredPermissions(
  permissions: readonly string[],
): string[] {
  return [
    ...new Set(
      permissions.map((permission) => permission.trim()).filter(Boolean),
    ),
  ];
}
