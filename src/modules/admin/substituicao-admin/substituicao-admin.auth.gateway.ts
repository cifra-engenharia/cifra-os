import "server-only";
import { randomBytes } from "node:crypto";
import { createSupabaseAdminClient } from "@/core/supabase/admin";
import {
  AdminTransferError,
  AdminTransferAuthRejection,
  type AdminTransfer,
  type AdminTransferAuthGateway,
} from "./substituicao-admin.contracts";

export const adminTransferFetch: typeof fetch = (input, init) =>
  fetch(input, {
    ...init,
    signal: init?.signal
      ? AbortSignal.any([init.signal, AbortSignal.timeout(5000)])
      : AbortSignal.timeout(5000),
  });
export class SupabaseAdminTransferAuthGateway implements AdminTransferAuthGateway {
  constructor(
    private readonly factory: typeof createSupabaseAdminClient = createSupabaseAdminClient,
  ) {}
  async identity(id: string) {
    try {
      const { data, error } =
        await this.factory(adminTransferFetch).auth.admin.getUserById(id);
      if (error?.status === 404 && error.code === "user_not_found") return null;
      if (error || data.user?.id !== id || !data.user.email) throw new Error();
      return {
        id,
        email: data.user.email.toLowerCase(),
        operacaoId:
          typeof data.user.app_metadata.admin_transfer_id === "string"
            ? data.user.app_metadata.admin_transfer_id
            : null,
        senhaTentativaId:
          typeof data.user.app_metadata.admin_transfer_password_attempt ===
          "string"
            ? data.user.app_metadata.admin_transfer_password_attempt
            : null,
      };
    } catch {
      throw new AdminTransferError("AUTH_FALHOU");
    }
  }
  async create(op: Pick<AdminTransfer, "id" | "authUserId" | "email">) {
    try {
      const { data, error } = await this.factory(
        adminTransferFetch,
      ).auth.admin.createUser({
        id: op.authUserId,
        email: op.email,
        password: randomBytes(48).toString("base64url"),
        email_confirm: true,
        app_metadata: { admin_transfer_id: op.id },
      });
      if (
        error &&
        typeof error.status === "number" &&
        error.status >= 400 &&
        error.status < 500 &&
        error.status !== 408
      )
        throw new AdminTransferAuthRejection("AUTH_FALHOU");
      if (
        error ||
        data.user?.id !== op.authUserId ||
        data.user.email?.toLowerCase() !== op.email ||
        data.user.app_metadata.admin_transfer_id !== op.id
      )
        throw new Error();
    } catch (error) {
      if (error instanceof AdminTransferAuthRejection) throw error;
      throw new AdminTransferError("AUTH_FALHOU");
    }
  }
  async password(
    id: string,
    password: string,
    context: { operacaoId: string; tentativaId: string },
  ) {
    try {
      const { data, error } = await this.factory(
        adminTransferFetch,
      ).auth.admin.updateUserById(id, {
        password,
        app_metadata: {
          admin_transfer_id: context.operacaoId,
          admin_transfer_password_attempt: context.tentativaId,
        },
      });
      if (
        error &&
        typeof error.status === "number" &&
        error.status >= 400 &&
        error.status < 500 &&
        error.status !== 408
      )
        throw new AdminTransferAuthRejection("AUTH_FALHOU");
      if (
        error ||
        data.user?.id !== id ||
        data.user.app_metadata.admin_transfer_password_attempt !==
          context.tentativaId ||
        data.user.app_metadata.admin_transfer_id !== context.operacaoId
      )
        throw new Error();
    } catch (error) {
      if (error instanceof AdminTransferAuthRejection) throw error;
      throw new AdminTransferError("AUTH_FALHOU");
    }
  }
  async delete(id: string) {
    try {
      const { error } = await this.factory(
        adminTransferFetch,
      ).auth.admin.deleteUser(id, false);
      if (error) throw new Error();
    } catch {
      throw new AdminTransferError("AUTH_FALHOU");
    }
  }
}
