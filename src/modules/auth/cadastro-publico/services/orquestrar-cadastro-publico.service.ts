import { createHash, randomUUID, timingSafeEqual } from "node:crypto";

import { CodigoFalhaCadastroPendente } from "@/generated/prisma/client";

import { CadastroPublicoError } from "../domain/errors";
import type {
  OrquestrarCadastroPublicoInput,
  OrquestrarCadastroPublicoOutput,
} from "../domain/types";
import type { CadastroPublicoAuthGateway } from "../gateways/cadastro-publico-auth.gateway";
import { buildCadastroConfirmationUrl } from "../gateways/auth-confirmation-url";
import { normalizeCorporateEmail } from "../security/normalization";
import type { GerenciarPendenciaCadastroPublicoService } from "./gerenciar-pendencia.service";
import type { TransicionarCadastroPendenteService } from "./transicionar-cadastro.service";

type PendingManager = Pick<
  GerenciarPendenciaCadastroPublicoService,
  "execute" | "compensarReenvio"
>;
type PendingTransition = Pick<
  TransicionarCadastroPendenteService,
  "vincularAuthUser" | "falhar"
>;
type NonceFactory = () => string;
type ConfirmationUrlFactory = () => string;
type PasswordPolicy = { validatePassword(password: string): Promise<void> };

const GENERIC_RESULT: OrquestrarCadastroPublicoOutput = {
  status: "AGUARDANDO_CONFIRMACAO_EMAIL",
};

function isSameNonce(expected: string, received: unknown): boolean {
  if (typeof received !== "string") {
    return false;
  }

  const expectedDigest = createHash("sha256").update(expected).digest();
  const receivedDigest = createHash("sha256").update(received).digest();

  return timingSafeEqual(expectedDigest, receivedDigest);
}

export class OrquestrarCadastroPublicoService {
  constructor(
    private readonly pendingManager: PendingManager,
    private readonly pendingTransition: PendingTransition,
    private readonly authGateway: CadastroPublicoAuthGateway,
    private readonly nonceFactory: NonceFactory = randomUUID,
    private readonly confirmationUrlFactory: ConfirmationUrlFactory = buildCadastroConfirmationUrl,
    private readonly passwordPolicy: PasswordPolicy = {
      async validatePassword(password) {
        if (Array.from(password).length < 8) {
          throw new CadastroPublicoError("ENTRADA_INVALIDA");
        }
      },
    },
  ) {}

  async execute(
    input: OrquestrarCadastroPublicoInput,
  ): Promise<OrquestrarCadastroPublicoOutput> {
    await this.passwordPolicy.validatePassword(input.senha);

    const email = normalizeCorporateEmail(input.email);
    const emailRedirectTo = this.confirmationUrlFactory();
    const pending = await this.pendingManager.execute({
      funcionarioId: input.funcionarioId,
      email,
      requestId: input.requestId,
    });

    if (pending.acao === "REENVIAR_CONFIRMAR_EMAIL") {
      try {
        await this.authGateway.reenviarConfirmacao({
          email,
          emailRedirectTo,
        });

        return GENERIC_RESULT;
      } catch {
        try {
          await this.pendingManager.compensarReenvio({
            cadastroPendenteId: pending.cadastroPendenteId,
            versao: pending.versao,
            reservaAnterior: pending.reservaAnterior,
          });
        } catch {
          // A tentativa permanece consumida quando a compensação perde a versão.
        }

        throw new CadastroPublicoError("CADASTRO_NAO_CONCLUIDO");
      }
    }

    return this.createAuthUser({
      funcionarioId: input.funcionarioId,
      email,
      senha: input.senha,
      requestId: input.requestId,
      cadastroPendenteId: pending.cadastroPendenteId,
      versao: pending.versao,
      emailRedirectTo,
    });
  }

  private async createAuthUser(input: {
    funcionarioId: string;
    email: string;
    senha: string;
    requestId: string;
    cadastroPendenteId: string;
    versao: number;
    emailRedirectTo: string;
  }): Promise<OrquestrarCadastroPublicoOutput> {
    const signupNonce = this.nonceFactory();
    let password: string | undefined = input.senha;
    let signupResult;

    try {
      signupResult = await this.authGateway.cadastrarUsuario({
        email: input.email,
        senha: password,
        signupNonce,
        emailRedirectTo: input.emailRedirectTo,
      });
    } catch {
      return this.failPending(
        input,
        CodigoFalhaCadastroPendente.AUTH_SIGNUP_FALHOU,
      );
    } finally {
      password = undefined;
      input.senha = "";
    }

    if (!signupResult?.usuario) {
      return this.failPending(
        input,
        CodigoFalhaCadastroPendente.AUTH_SIGNUP_FALHOU,
      );
    }

    let verifiedUser;

    try {
      verifiedUser = await this.authGateway.consultarUsuarioPorId(
        signupResult.usuario.id,
      );
    } catch {
      return this.failPending(
        input,
        CodigoFalhaCadastroPendente.AUTH_SIGNUP_FALHOU,
      );
    }

    if (
      !verifiedUser ||
      verifiedUser.id !== signupResult.usuario.id ||
      !isSameNonce(signupNonce, verifiedUser.userMetadata.signup_nonce)
    ) {
      return this.failPending(
        input,
        CodigoFalhaCadastroPendente.AUTH_SIGNUP_FALHOU,
      );
    }

    if (signupResult.sessaoCriada) {
      const failureCode = await this.compensateCreatedAuthUser(
        verifiedUser.id,
        CodigoFalhaCadastroPendente.AUTH_SIGNUP_FALHOU,
      );
      return this.failPending(input, failureCode);
    }

    let boundPending;

    try {
      boundPending = await this.pendingTransition.vincularAuthUser({
        cadastroPendenteId: input.cadastroPendenteId,
        authUserId: verifiedUser.id,
        versao: input.versao,
      });
    } catch {
      const failureCode = await this.compensateCreatedAuthUser(
        verifiedUser.id,
        CodigoFalhaCadastroPendente.AUTH_SIGNUP_FALHOU,
      );
      return this.failPending(input, failureCode);
    }

    const userMetadata = { ...verifiedUser.userMetadata };
    delete userMetadata.signup_nonce;

    try {
      await this.authGateway.atualizarMetadata(verifiedUser.id, {
        userMetadata,
        appMetadata: {
          ...verifiedUser.appMetadata,
          funcionario_id: input.funcionarioId,
        },
      });
    } catch {
      const failureCode = await this.compensateCreatedAuthUser(
        verifiedUser.id,
        CodigoFalhaCadastroPendente.APP_METADATA_FALHOU,
      );
      return this.failPending(
        {
          ...input,
          versao: boundPending.versao,
        },
        failureCode,
      );
    }

    return GENERIC_RESULT;
  }

  private async compensateCreatedAuthUser(
    authUserId: string,
    intendedCode: CodigoFalhaCadastroPendente,
  ): Promise<CodigoFalhaCadastroPendente> {
    try {
      await this.authGateway.excluirUsuario(authUserId);
      return intendedCode;
    } catch {
      return CodigoFalhaCadastroPendente.COMPENSACAO_AUTH_FALHOU;
    }
  }

  private async failPending(
    input: {
      cadastroPendenteId: string;
      requestId: string;
      versao: number;
    },
    codigoFalha: CodigoFalhaCadastroPendente,
  ): Promise<never> {
    try {
      await this.pendingTransition.falhar({
        cadastroPendenteId: input.cadastroPendenteId,
        requestId: input.requestId,
        versao: input.versao,
        codigoFalha,
      });
    } catch {
      // O erro público permanece genérico mesmo se a marcação local falhar.
    }

    throw new CadastroPublicoError("CADASTRO_NAO_CONCLUIDO");
  }
}
