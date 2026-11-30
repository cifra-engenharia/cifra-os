import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";

import { prismaTest } from "@/core/database/prisma-test";
import { executarCriacaoCadastroPublico } from "@/modules/auth/cadastro-publico/actions/cadastro-publico.submission";
import type {
  AuthUserCadastroPublico,
  AtualizarMetadataAuthInput,
  CadastroPublicoAuthGateway,
  CadastrarUsuarioAuthInput,
} from "@/modules/auth/cadastro-publico/gateways/cadastro-publico-auth.gateway";
import { PrismaCadastroPublicoRepository } from "@/modules/auth/cadastro-publico/repositories/cadastro-publico.repository";
import { extractAuthenticatedCadastroIdentity } from "@/modules/auth/cadastro-publico/services/auth-identity";
import { BootstrapUsuarioLocalService } from "@/modules/auth/cadastro-publico/services/bootstrap-usuario-local.service";
import { GerenciarPendenciaCadastroPublicoService } from "@/modules/auth/cadastro-publico/services/gerenciar-pendencia.service";
import { OrquestrarCadastroPublicoService } from "@/modules/auth/cadastro-publico/services/orquestrar-cadastro-publico.service";
import { TransicionarCadastroPendenteService } from "@/modules/auth/cadastro-publico/services/transicionar-cadastro.service";

class InterfaceFlowAuthGateway implements CadastroPublicoAuthGateway {
  readonly users = new Map<string, AuthUserCadastroPublico>();

  async cadastrarUsuario(input: CadastrarUsuarioAuthInput) {
    const user: AuthUserCadastroPublico = {
      id: randomUUID(),
      userMetadata: { signup_nonce: input.signupNonce },
      appMetadata: {},
    };
    this.users.set(user.id, user);

    return {
      usuario: user,
      sessaoCriada: false,
    };
  }

  async reenviarConfirmacao(): Promise<void> {}

  async consultarUsuarioPorId(
    authUserId: string,
  ): Promise<AuthUserCadastroPublico | null> {
    return this.users.get(authUserId) ?? null;
  }

  async atualizarMetadata(
    authUserId: string,
    input: AtualizarMetadataAuthInput,
  ): Promise<void> {
    const current = this.users.get(authUserId);

    if (!current) {
      throw new Error("Usuário simulado ausente.");
    }

    const userMetadata = { ...current.userMetadata, ...input.userMetadata };
    if (userMetadata.signup_nonce === null) delete userMetadata.signup_nonce;
    this.users.set(authUserId, {
      ...current,
      userMetadata,
      appMetadata: { ...current.appMetadata, ...input.appMetadata },
    });
  }

  async excluirUsuario(authUserId: string): Promise<void> {
    this.users.delete(authUserId);
  }
}

const repository = new PrismaCadastroPublicoRepository(prismaTest);
const senha = "senha-de-teste-do-cadastro";

describe("cadastro com e-mail corporativo no schema test", () => {
  it("confirma uma conta sem funcionário e cria um único usuário aguardando perfil", async () => {
    const email = `it-cadastro-${randomUUID()}@cifraengenharia.com.br`;
    const gateway = new InterfaceFlowAuthGateway();
    const service = new OrquestrarCadastroPublicoService(
      new GerenciarPendenciaCadastroPublicoService(repository),
      new TransicionarCadastroPendenteService(repository),
      gateway,
      randomUUID,
      () => "http://127.0.0.1:3100/auth/confirm",
    );
    const bootstrap = new BootstrapUsuarioLocalService(repository);

    try {
      await expect(
        executarCriacaoCadastroPublico(
          { email, senha, confirmarSenha: senha },
          {
            orquestrar: (input) => service.execute(input),
            requestIdFactory: randomUUID,
          },
        ),
      ).resolves.toEqual({ status: "SUCESSO" });

      const pending = await prismaTest.cadastroPendente.findFirstOrThrow({
        where: { email },
      });
      expect(pending).toMatchObject({
        funcionarioId: null,
        status: "PENDENTE",
      });
      expect(
        await prismaTest.usuario.findUnique({ where: { email } }),
      ).toBeNull();

      const authUser = gateway.users.get(pending.authUserId ?? "");
      if (!authUser) throw new Error("Cadastro ausente no Auth.");
      const identity = extractAuthenticatedCadastroIdentity({
        sub: authUser.id,
        email,
        app_metadata: authUser.appMetadata,
      });
      await expect(
        bootstrap.execute({
          ...identity,
          email: "divergente@cifraengenharia.com.br",
          requestId: randomUUID(),
        }),
      ).rejects.toMatchObject({ code: "EMAIL_DIVERGENTE" });

      await expect(
        bootstrap.execute({ ...identity, requestId: randomUUID() }),
      ).rejects.toMatchObject({ code: "PROVA_NAVEGADOR_INVALIDA" });
      const created = await bootstrap.execute({
        ...identity,
        cadastroPendenteId: pending.id,
        requestId: randomUUID(),
      });
      expect(created).toMatchObject({
        status: "AGUARDANDO_ACESSO",
        criado: true,
      });
      await expect(
        bootstrap.execute({ ...identity, requestId: randomUUID() }),
      ).resolves.toEqual({
        ...created,
        criado: false,
      });
      await expect(
        prismaTest.usuario.findUnique({
          where: { email },
          include: { perfis: true },
        }),
      ).resolves.toMatchObject({
        funcionarioId: null,
        tipoUsuario: "REGULAR",
        perfis: [],
      });

      const audit = await prismaTest.auditoria.findMany({
        where: { entidadeId: { in: [pending.id, created.usuarioId] } },
      });
      const serialized = JSON.stringify(audit);
      expect(serialized).not.toContain(email);
      expect(serialized).not.toContain(senha);
      expect(serialized).not.toContain("signup_nonce");
    } finally {
      const pending = await prismaTest.cadastroPendente.findMany({
        where: { email },
        select: { id: true },
      });
      const user = await prismaTest.usuario.findUnique({
        where: { email },
        select: { id: true },
      });
      await prismaTest.auditoria.deleteMany({
        where: {
          entidadeId: {
            in: [...pending.map(({ id }) => id), ...(user ? [user.id] : [])],
          },
        },
      });
      await prismaTest.cadastroPendente.deleteMany({ where: { email } });
      await prismaTest.usuario.deleteMany({ where: { email } });
    }
  });

  it("recusa uma identidade sem vínculo que não passou pelo cadastro público", async () => {
    await expect(
      new BootstrapUsuarioLocalService(repository).execute({
        authUserId: randomUUID(),
        funcionarioId: null,
        email: "sem-pendencia@cifraengenharia.com.br",
        requestId: randomUUID(),
      }),
    ).rejects.toMatchObject({ code: "PENDENCIA_NAO_ENCONTRADA" });
  });
});
