import "server-only";
import { createSupabaseAdminClient } from "@/core/supabase/admin";
import {
  UsuarioEmailError,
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
    try {
      const { data, error } =
        await this.factory(boundedFetch).auth.admin.getUserById(id);
      if (error || data.user?.id !== id || !data.user.email) throw new Error();
      return data.user.email.trim().toLowerCase();
    } catch {
      throw new UsuarioEmailError("AUTH_FALHOU");
    }
  }
  async update(id: string, email: string): Promise<void> {
    try {
      const { data, error } = await this.factory(
        boundedFetch,
      ).auth.admin.updateUserById(id, { email, email_confirm: true });
      if (
        error?.code === "email_exists" ||
        error?.code === "email_address_conflict"
      )
        throw new UsuarioEmailError("EMAIL_DUPLICADO");
      if (
        error ||
        data.user?.id !== id ||
        data.user.email?.toLowerCase() !== email
      )
        throw new UsuarioEmailError("AUTH_FALHOU");
    } catch (error) {
      if (error instanceof UsuarioEmailError) throw error;
      throw new UsuarioEmailError("AUTH_FALHOU");
    }
  }
}
