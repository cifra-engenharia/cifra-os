import { randomInt, randomUUID } from "node:crypto";
import { afterAll, describe, expect, it, vi } from "vitest";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { localDatabaseUrl } from "@/core/database/environment";
import { prismaTest } from "@/core/database/prisma-test";
import { withAdminTransferFixture } from "../admin-transfer-fixture";
import { createFuncionarioPessoaData } from "../funcionario-fixtures";
import { PrismaSessionAccessRepository } from "@/modules/auth/session/session-access.repository";
import { ResolveSessionAccessService } from "@/modules/auth/session/session-access.service";
import { PrismaSessionPolicyRepository } from "@/modules/auth/session/session-policy.repository";
import { EnforceSessionPolicyService } from "@/modules/auth/session/session-policy.service";
import { TemporaryPasswordService } from "@/modules/auth/senha-temporaria/temporary-password.service";
import { PrismaTemporaryPasswordRepository } from "@/modules/auth/senha-temporaria/temporary-password.repository";
import { TemporaryPasswordHmac } from "@/modules/auth/senha-temporaria/credential";

afterAll(() => prismaTest.$disconnect());
describe("revalidação da sessão durante redefinição", () => {
  it.each(["ADMIN", "REGULAR"] as const)(
    "%s perde autorização quando a redefinição conclui entre as duas leituras",
    (tipoUsuario) =>
      withAdminTransferFixture(async (db) => {
        let funcionarioId: string | null = null;
        if (tipoUsuario === "ADMIN") {
          await db.usuario.updateMany({
            where: { tipoUsuario: "ADMIN", status: "ATIVO" },
            data: { status: "INATIVO" },
          });
        } else {
          const employee = await db.funcionario.create({
            data: {
              ...createFuncionarioPessoaData(),
              cpf: String(randomInt(10_000_000_000, 99_999_999_999)),
            },
          });
          funcionarioId = employee.id;
        }
        const user = await db.usuario.create({
          data: {
            authUserId: randomUUID(),
            email: `${randomUUID()}@cifraengenharia.com.br`,
            tipoUsuario,
            status: "ATIVO",
            funcionarioId,
          },
        });
        const sessionId = randomUUID();
        const claims = {
          sub: user.authUserId,
          email: user.email,
          session_id: sessionId,
          iat: Math.floor(Date.now() / 1000),
          app_metadata: funcionarioId ? { funcionario_id: funcionarioId } : {},
        };
        const gateway = {
          getClaims: vi.fn(async () => claims),
          signOutCurrent: vi.fn(),
          signInWithPassword: vi.fn(),
        };
        const policy = {
          getSessionPolicy: async () => ({
            timeoutInatividadeMinutos: 240,
            duracaoMaximaHoras: 8,
          }),
          getTemporaryPasswordPolicy: async () => ({
            validadeMinutos: 30,
            tentativasMaximas: 3,
          }),
        };
        const enforcer = new EnforceSessionPolicyService(
          new PrismaSessionPolicyRepository(db),
          policy,
        );
        const repository = new PrismaSessionAccessRepository(db);
        // Legitimate control: the same identity and policy can access before reset.
        const normal = new ResolveSessionAccessService(
          repository,
          gateway,
          enforcer,
        );
        expect(await normal.execute({ iniciarSessao: true })).toMatchObject({
          status: "AUTORIZADO",
          tipoUsuario,
        });
        const passwords = new TemporaryPasswordService(
          new PrismaTemporaryPasswordRepository(db),
          policy,
          new TemporaryPasswordHmac(() => Buffer.alloc(32, 40)),
        );
        const racing = new ResolveSessionAccessService(repository, gateway, {
          async execute(input) {
            await enforcer.execute(input);
            // Deterministic interleaving: reset persists after policy validation.
            await passwords.issue({
              userId: user.id,
              actorId: user.id,
              type: tipoUsuario === "ADMIN" ? "ADMIN" : "USUARIO_COMUM",
            });
          },
        });
        expect(await racing.execute()).toEqual({
          status: "TROCA_SENHA_OBRIGATORIA",
          usuarioId: user.id,
          sessionId,
        });
        expect(
          await db.sessaoAplicacao.count({ where: { usuarioId: user.id } }),
        ).toBe(0);
        expect(await normal.execute()).toEqual({ status: "BLOQUEADO" });
        // A new login is still accepted, restricted to the mandatory-change flow.
        const newSessionId = randomUUID();
        gateway.getClaims.mockResolvedValue({
          ...claims,
          session_id: newSessionId,
        });
        expect(await normal.execute({ iniciarSessao: true })).toEqual({
          status: "TROCA_SENHA_OBRIGATORIA",
          usuarioId: user.id,
          sessionId: newSessionId,
        });
      }),
  );
  it("restringe a requisição enquanto outra conexão confirma a redefinição", async () => {
    const { user, employee } = await prismaTest.$transaction(async (tx) => {
      const employee = await tx.funcionario.create({
        data: {
          ...createFuncionarioPessoaData(),
          cpf: String(randomInt(10_000_000_000, 99_999_999_999)),
        },
      });
      const user = await tx.usuario.create({
        data: {
          authUserId: randomUUID(),
          email: `${randomUUID()}@cifraengenharia.com.br`,
          tipoUsuario: "REGULAR",
          status: "ATIVO",
          funcionarioId: employee.id,
        },
      });
      return { user, employee };
    });
    let resume!: () => void;
    let validated!: () => void;
    const gate = new Promise<void>((resolve) => {
      resume = resolve;
    });
    const ready = new Promise<void>((resolve) => {
      validated = resolve;
    });
    let request: ReturnType<ResolveSessionAccessService["execute"]> | undefined;
    const resetDatabase = new PrismaClient({
      adapter: new PrismaPg(
        {
          connectionString: localDatabaseUrl(
            process.env.TEST_DATABASE_URL,
            "test",
          ),
          options: "-c search_path=test",
        },
        { schema: "test" },
      ),
    });
    try {
      const sessionId = randomUUID();
      const claims = {
        sub: user.authUserId,
        email: user.email,
        session_id: sessionId,
        iat: Math.floor(Date.now() / 1000),
        app_metadata: { funcionario_id: employee.id },
      };
      const gateway = {
        getClaims: vi.fn(async () => claims),
        signOutCurrent: vi.fn(),
        signInWithPassword: vi.fn(),
      };
      const policy = {
        getSessionPolicy: async () => ({
          timeoutInatividadeMinutos: 240,
          duracaoMaximaHoras: 8,
        }),
        getTemporaryPasswordPolicy: async () => ({
          validadeMinutos: 30,
          tentativasMaximas: 3,
        }),
      };
      const enforcer = new EnforceSessionPolicyService(
        new PrismaSessionPolicyRepository(prismaTest),
        policy,
      );
      const resolver = new ResolveSessionAccessService(
        new PrismaSessionAccessRepository(prismaTest),
        gateway,
        {
          async execute(input) {
            await enforcer.execute(input);
            validated();
            await gate;
          },
        },
      );
      request = resolver.execute({ iniciarSessao: true });
      await Promise.race([
        ready,
        request.then(() => {
          throw new Error("Requisição encerrou antes da intercalação.");
        }),
      ]);
      const [reader] = await prismaTest.$queryRaw<
        Array<{ pid: number }>
      >`SELECT pg_backend_pid() AS pid`;
      const [writer] = await resetDatabase.$queryRaw<
        Array<{ pid: number }>
      >`SELECT pg_backend_pid() AS pid`;
      expect(writer.pid).not.toBe(reader.pid);
      const passwords = new TemporaryPasswordService(
        new PrismaTemporaryPasswordRepository(resetDatabase),
        policy,
        new TemporaryPasswordHmac(() => Buffer.alloc(32, 40)),
      );
      // An independent connection commits while the request is paused.
      await passwords.issue({
        userId: user.id,
        actorId: user.id,
        type: "USUARIO_COMUM",
      });
      resume();
      expect(await request).toEqual({
        status: "TROCA_SENHA_OBRIGATORIA",
        usuarioId: user.id,
        sessionId,
      });
      expect(
        await prismaTest.sessaoAplicacao.count({
          where: { usuarioId: user.id },
        }),
      ).toBe(0);
    } finally {
      resume();
      await request?.catch(() => {});
      await resetDatabase.$disconnect();
      await prismaTest.$transaction(async (tx) => {
        await tx.auditoria.deleteMany({ where: { usuarioId: user.id } });
        await tx.redefinicaoSenha.deleteMany({
          where: { usuarioAlvoId: user.id },
        });
        await tx.sessaoAplicacao.deleteMany({ where: { usuarioId: user.id } });
        await tx.usuario.delete({ where: { id: user.id } });
        await tx.funcionario.delete({ where: { id: employee.id } });
      });
    }
  });
});
