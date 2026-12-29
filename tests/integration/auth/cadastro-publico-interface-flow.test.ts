import { randomUUID } from "node:crypto";
import { limparAvisosCadastro } from "./limpar-avisos-cadastro";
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
  const cenarios = [
    "ativo",
    "inativo",
    "ausente",
    "com permissões",
    "fora de dev",
  ];

  it.each(cenarios)("confirma com perfil inicial %s", async (situacao) => {
    const email = `it-cadastro-${randomUUID()}@cifraengenharia.com.br`;
    const gateway = new InterfaceFlowAuthGateway();
    const service = new OrquestrarCadastroPublicoService(
      new GerenciarPendenciaCadastroPublicoService(repository),
      new TransicionarCadastroPendenteService(repository),
      gateway,
      randomUUID,
      () => "http://127.0.0.1:3100/auth/confirm",
    );
    const bootstrap = new BootstrapUsuarioLocalService(
      repository,
      situacao !== "fora de dev",
    );
    const perfil =
      situacao === "ausente"
        ? null
        : await prismaTest.perfil.create({
            data: {
              nome: "Portais básicos",
              ativo: situacao !== "inativo",
              ...(situacao === "com permissões" && {
                permissoes: {
                  create: {
                    permissao: {
                      connect: { codigo: "admin.usuarios.gerenciar_perfis" },
                    },
                  },
                },
              }),
            },
          });
    const perfilId = situacao === "ativo" ? perfil!.id : null;

    try {
      await expect(
        executarCriacaoCadastroPublico(
          { nome: "Maria Silva", email, senha, confirmarSenha: senha, ufLotacao: "PI" },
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
        nome: "Maria Silva",
        ufLotacao: "PI",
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
      const agora = new Date();
      const sessaoConfirmada = {
        sessionId: randomUUID(),
        iniciadaEm: agora,
        ultimaAtividadeEm: agora,
        timeoutInatividadeMinutos: 240,
        duracaoMaximaHoras: 8,
      };
      const input = {
        ...identity,
        cadastroPendenteId: pending.id,
        sessaoConfirmada,
      };
      const resultados = await Promise.all([
        bootstrap.execute({ ...input, requestId: randomUUID() }),
        bootstrap.execute({ ...input, requestId: randomUUID() }),
      ]);
      expect(resultados.filter((resultado) => resultado.criado)).toHaveLength(
        1,
      );
      const created = resultados.find((resultado) => resultado.criado)!;
      expect(created).toMatchObject({
        status: perfilId ? "ATIVO" : "AGUARDANDO_ACESSO",
        criado: true,
      });
      expect(resultados.find((resultado) => !resultado.criado)).toEqual({
        ...created,
        criado: false,
      });
      await expect(
        bootstrap.execute({
          ...input,
          cadastroPendenteId: randomUUID(),
          requestId: randomUUID(),
        }),
      ).rejects.toMatchObject({ code: "PROVA_NAVEGADOR_INVALIDA" });
      await expect(
        bootstrap.execute({ ...identity, requestId: randomUUID() }),
      ).resolves.toEqual({
        ...created,
        criado: false,
      });
      await expect(
        prismaTest.usuario.findUnique({
          where: { email },
          include: { perfis: true, sessoesAplicacao: true },
        }),
      ).resolves.toMatchObject({
        funcionarioId: null,
        nome: "Maria Silva",
        ufLotacao: "PI",
        tipoUsuario: "REGULAR",
        perfis: perfilId ? [{ perfilId }] : [],
        sessoesAplicacao: perfilId ? [sessaoConfirmada] : [],
      });

      const eventos = await prismaTest.eventoNotificacao.findMany({
        where: { alvoId: created.usuarioId, tipo: "CADASTRO_CONFIRMADO" },
      });
      expect(eventos).toHaveLength(1);
      expect(eventos[0].conteudo).toContain("Maria Silva");
      expect(eventos[0].conteudo).toContain(email);
      const audit = await prismaTest.auditoria.findMany({
        where: { entidadeId: { in: [pending.id, created.usuarioId] } },
      });
      const serialized = JSON.stringify(audit);
      const criacoes = audit.filter(
        (evento) => evento.entidadeId === created.usuarioId,
      );
      expect(criacoes).toHaveLength(1);
      expect(criacoes[0]).toMatchObject({
        dadosNovos: {
          status: created.status,
          nomeDefinido: true,
          uf_lotacao: "PI",
        },
        camposAlterados: [
          "tipo_usuario",
          "status",
          "nomeDefinido",
          "uf_lotacao",
          ...(perfilId ? ["perfilIds"] : []),
        ],
      });
      if (perfilId) {
        expect(criacoes[0].dadosNovos).toMatchObject({ perfilIds: [perfilId] });
        await prismaTest.sessaoAplicacao.delete({
          where: { sessionId: sessaoConfirmada.sessionId },
        });
        await expect(
          bootstrap.execute({ ...input, requestId: randomUUID() }),
        ).resolves.toEqual({ ...created, criado: false });
        expect(
          await prismaTest.sessaoAplicacao.count({
            where: { usuarioId: created.usuarioId },
          }),
        ).toBe(0);
        await prismaTest.usuarioPerfil.delete({
          where: {
            usuarioId_perfilId: { usuarioId: created.usuarioId, perfilId },
          },
        });
        await expect(
          bootstrap.execute({ ...identity, requestId: randomUUID() }),
        ).resolves.toEqual({
          usuarioId: created.usuarioId,
          status: "AGUARDANDO_ACESSO",
          criado: false,
        });
        expect(
          await prismaTest.usuarioPerfil.count({
            where: { usuarioId: created.usuarioId },
          }),
        ).toBe(0);
      }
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
      if (user) await limparAvisosCadastro([user.id]);
      await prismaTest.auditoria.deleteMany({
        where: {
          entidadeId: {
            in: [...pending.map(({ id }) => id), ...(user ? [user.id] : [])],
          },
        },
      });
      await prismaTest.cadastroPendente.deleteMany({ where: { email } });
      await prismaTest.usuario.deleteMany({ where: { email } });
      if (perfil) await prismaTest.perfil.delete({ where: { id: perfil.id } });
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
