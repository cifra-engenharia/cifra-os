import "server-only";
import { createSupabaseAdminClient } from "@/core/supabase/admin";
import {
  UsuarioEmailError,
  UsuarioEmailAuthRejection,
  type UsuarioEmailAuthGateway,
} from "./usuario-email.contracts";

const boundedFetch: typeof fetch = (input, init) =>
  fetch(input, {
    ...init,
    signal: init?.signal
      ? AbortSignal.any([init.signal, AbortSignal.timeout(5000)])
      : AbortSignal.timeout(5000),
  });
export class SupabaseUsuarioEmailAuthGateway implements UsuarioEmailAuthGateway {
  constructor(
    private readonly factory: typeof createSupabaseAdminClient = createSupabaseAdminClient,
  ) {}
  async email(id: string): Promise<string> {
    return (await this.state(id)).email;
  }
  async state(id: string) {
    try {
      const { data, error } =
        await this.factory(boundedFetch).auth.admin.getUserById(id);
      if (error || data.user?.id !== id || !data.user.email) throw new Error();
      return {
        email: data.user.email.trim().toLowerCase(),
        tentativaId:
          typeof data.user.app_metadata?.admin_email_attempt === "string"
            ? data.user.app_metadata.admin_email_attempt
            : null,
      };
    } catch {
      throw new UsuarioEmailError("AUTH_FALHOU");
    }
  }
  async update(id: string, email: string, tentativaId?: string): Promise<void> {
    try {
      const { data, error } = await this.factory(
        boundedFetch,
      ).auth.admin.updateUserById(id, {
        email,
        email_confirm: true,
        ...(tentativaId
          ? { app_metadata: { admin_email_attempt: tentativaId } }
          : {}),
      });
      if (
        error?.code === "email_exists" ||
        error?.code === "email_address_conflict"
      )
        throw new UsuarioEmailAuthRejection("EMAIL_DUPLICADO");
      if (
        error &&
        typeof error.status === "number" &&
        error.status >= 400 &&
        error.status < 500 &&
        error.status !== 408
      )
        throw new UsuarioEmailAuthRejection("AUTH_FALHOU");
      if (
        error ||
        data.user?.id !== id ||
        data.user.email?.toLowerCase() !== email ||
        (tentativaId &&
          data.user.app_metadata?.admin_email_attempt !== tentativaId)
      )
        throw new UsuarioEmailError("AUTH_FALHOU");
    } catch (error) {
      if (error instanceof UsuarioEmailError) throw error;
      throw new UsuarioEmailError("AUTH_FALHOU");
    }
  }
}
