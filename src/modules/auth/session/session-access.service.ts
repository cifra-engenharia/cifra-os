import { StatusUsuario, TipoUsuario } from "@/generated/prisma/client";

import { normalizeCorporateEmail } from "../cadastro-publico/security/normalization";
import { extractAuthenticatedCadastroIdentity } from "../cadastro-publico/services/auth-identity";
import { validateUuid } from "../cadastro-publico/services/validation";
import type { SessionAccessRepository } from "./session-access.repository";
import type { SessionAuthGateway, SessionClaims } from "./session-auth.gateway";
import type {
  CandidateAccess,
  CandidateResolver,
} from "@/modules/admin/substituicao-admin/substituicao-admin.contracts";

type SessionPolicyEnforcer = {
  execute(input: {
    claims: SessionClaims;
    usuarioId: string;
    iniciarSessao: boolean;
    email?: string;
  }): Promise<void>;
};

export type SessionAccessResult =
  | CandidateAccess
  | {
      status: "AUTORIZADO";
      usuarioId: string;
      tipoUsuario: TipoUsuario;
      identificacao: string;
      contextoAcesso?: string | null;
      incorporacao?: { email: string };
    }
  | { status: "AGUARDANDO_ACESSO" }
  | { status: "TROCA_SENHA_OBRIGATORIA"; usuarioId: string; sessionId: string }
  | { status: "NAO_AUTENTICADO" }
  | { status: "BLOQUEADO" };

export class ResolveSessionAccessService {
  constructor(
    private readonly repository: SessionAccessRepository,
    private readonly authGateway: SessionAuthGateway,
    private readonly sessionPolicy?: SessionPolicyEnforcer,
    private readonly candidate?: CandidateResolver,
  ) {}

  async execute(
    input: {
      iniciarSessao?: boolean;
      claimsVerificadas?: SessionClaims;
    } = {},
  ): Promise<SessionAccessResult> {
    const claims =
      input.claimsVerificadas ?? (await this.authGateway.getClaims());

    if (!claims) {
      return { status: "NAO_AUTENTICADO" };
    }

    try {
      return await this.resolveAuthenticatedClaims(
        claims,
        input.iniciarSessao === true,
      );
    } catch {
      await this.invalidateCurrentSession();
      return { status: "BLOQUEADO" };
    }
  }

  private async resolveAuthenticatedClaims(
    claims: SessionClaims,
    iniciarSessao: boolean,
  ): Promise<SessionAccessResult> {
    if (typeof claims.sub !== "string" || typeof claims.email !== "string") {
      throw new Error("Identidade inválida.");
    }

    const authUserId = validateUuid(claims.sub);
    const email = normalizeCorporateEmail(claims.email);
    const initialUser = await this.repository.findByAuthUserId(authUserId);

    if (!initialUser && this.candidate) {
      const access = await this.candidate.resolve(claims);
      if (access) return access;
    }

    if (
      !initialUser ||
      initialUser.authUserId !== authUserId ||
      initialUser.email !== email
    ) {
      throw new Error("Vínculo local inválido.");
    }

    if (
      initialUser.bloqueioTecnicoEmail ||
      initialUser.status === StatusUsuario.INATIVO
    ) {
      throw new Error("Usuário inativo.");
    }

    await this.sessionPolicy?.execute({
      claims,
      usuarioId: initialUser.id,
      iniciarSessao,
      email,
    });

    // Use one fresh snapshot for every decision after policy enforcement.
    // Password, role, status and identity may have changed since the first read.
    const user = await this.repository.findByAuthUserId(authUserId);
    if (
      !user ||
      user.id !== initialUser.id ||
      user.authUserId !== authUserId ||
      user.email !== email ||
      user.bloqueioTecnicoEmail ||
      user.status === StatusUsuario.INATIVO
    ) {
      throw new Error("Acesso bloqueado.");
    }

    if (user.trocaSenhaObrigatoria) {
      if (typeof claims.session_id !== "string") {
        throw new Error("Sessão inválida.");
      }
      return {
        status: "TROCA_SENHA_OBRIGATORIA",
        usuarioId: user.id,
        sessionId: validateUuid(claims.session_id),
      };
    }

    if (user.tipoUsuario === TipoUsuario.ADMIN) {
      if (user.status !== StatusUsuario.ATIVO || user.funcionarioId !== null) {
        throw new Error("Admin inválido.");
      }

      return {
        status: "AUTORIZADO",
        usuarioId: user.id,
        tipoUsuario: TipoUsuario.ADMIN,
        identificacao: sanitizeAuthenticatedEmail(user.email),
      };
    }

    if (user.tipoUsuario !== TipoUsuario.REGULAR) {
      throw new Error("Tipo de usuário inválido.");
    }

    const identity = extractAuthenticatedCadastroIdentity(claims);

    if (
      user.funcionarioId !== identity.funcionarioId ||
      user.authUserId !== identity.authUserId ||
      user.email !== identity.email
    ) {
      throw new Error("Vínculo do funcionário inválido.");
    }

    if (user.status === StatusUsuario.AGUARDANDO_ACESSO) {
      return { status: "AGUARDANDO_ACESSO" };
    }

    if (user.status !== StatusUsuario.ATIVO) {
      throw new Error("Status inválido.");
    }

    return {
      status: "AUTORIZADO",
      usuarioId: user.id,
      tipoUsuario: TipoUsuario.REGULAR,
      identificacao: sanitizeAuthenticatedEmail(user.email),
    };
  }

  private async invalidateCurrentSession(): Promise<void> {
    try {
      await this.authGateway.signOutCurrent();
    } catch {
      // A decisão de acesso permanece fechada mesmo se o logout falhar.
    }
  }
}

export function sanitizeAuthenticatedEmail(email: string): string {
  const [localPart, domain] = email.split("@");

  if (!localPart || !domain) {
    return "Usuário autenticado";
  }

  return `${localPart.slice(0, 1)}***@${domain}`;
}
