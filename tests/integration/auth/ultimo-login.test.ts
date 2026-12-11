import { randomInt, randomUUID } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { localDatabaseUrl } from "@/core/database/environment";
import { afterAll, describe, expect, it, vi } from "vitest";
import { prismaTest } from "@/core/database/prisma-test";
import { createFuncionarioPessoaData } from "../funcionario-fixtures";
import { PrismaUltimoLoginRepository } from "@/modules/auth/login/ultimo-login.repository";
import { RegistrarUltimoLoginService } from "@/modules/auth/login/services/ultimo-login.service";
import { executarLogin } from "@/modules/auth/login/services/login.service";
import { PrismaSessionAccessRepository } from "@/modules/auth/session/session-access.repository";
import { ResolveSessionAccessService } from "@/modules/auth/session/session-access.service";
import { PrismaUsuarioRepository } from "@/modules/admin/usuarios/usuarios.repository";
import {
  presentUsuario,
  presentUsuarioDetail,
} from "@/modules/admin/usuarios/usuarios.presentation";

const connectionString = localDatabaseUrl(
  process.env.TEST_DATABASE_URL,
  "test",
);
const writerClient = new PrismaClient({
  adapter: new PrismaPg(
    { connectionString, options: "-c search_path=test", max: 1 },
    { schema: "test" },
  ),
});
afterAll(async () => {
  await writerClient.$disconnect();
  await prismaTest.$disconnect();
});
async function withUser(
  work: (
    user: Awaited<ReturnType<typeof prismaTest.usuario.create>>,
  ) => Promise<void>,
) {
  const employee = await prismaTest.funcionario.create({
    data: {
      ...createFuncionarioPessoaData(),
      cpf: String(randomInt(10_000_000_000, 99_999_999_999)),
    },
  });
  try {
    const user = await prismaTest.usuario.create({
      data: {
        authUserId: randomUUID(),
        funcionarioId: employee.id,
        email: `ultimo-login-${randomUUID()}@cifraengenharia.com.br`,
        status: "ATIVO",
      },
    });
    try {
      await work(user);
    } finally {
      await prismaTest.usuario.delete({ where: { id: user.id } });
    }
  } finally {
    await prismaTest.funcionario.delete({ where: { id: employee.id } });
  }
}

describe("último login no PostgreSQL local", () => {
  it("não inverte mutex e linha ao concorrer com uma operação de senha", async () => {
    await withUser(async (user) => {
      let write: Promise<unknown> | undefined;
      try {
        await prismaTest.$transaction(
          async (tx) => {
            await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended('admin.transfer', 0))`;
            write = new PrismaUltimoLoginRepository(writerClient)
              .registrar(user.id, new Date())
              .then(
                () => ({ ok: true }),
                () => ({ ok: false }),
              );
            // O trigger possui WHEN OLD.tipo_usuario = ADMIN: um UPDATE do
            // regular conclui mesmo enquanto a outra conexão segura o mutex.
            expect(await write).toEqual({ ok: true });
            await tx.usuario.update({
              where: { id: user.id },
              data: { trocaSenhaObrigatoria: true },
            });
          },
          { timeout: 10000 },
        );
        expect(await write).toEqual({ ok: true });
      } finally {
        await write;
      }
    });
  });
  it("coluna é opcional, sem default, e consultas preservam ausência e data", async () => {
    const columns = await prismaTest.$queryRaw<
      Array<{
        is_nullable: string;
        column_default: string | null;
        data_type: string;
      }>
    >`
      SELECT is_nullable, column_default, data_type FROM information_schema.columns
      WHERE table_schema = 'test' AND table_name = 'usuarios' AND column_name = 'ultimo_login'
    `;
    expect(columns).toEqual([
      {
        is_nullable: "YES",
        column_default: null,
        data_type: "timestamp with time zone",
      },
    ]);
    await withUser(async (user) => {
      const users = new PrismaUsuarioRepository(prismaTest);
      const writer = new PrismaUltimoLoginRepository(prismaTest);
      expect(user.ultimoLogin).toBeNull();
      for (const at of [null, new Date("2026-11-13T14:00:00Z")]) {
        if (at) await writer.registrar(user.id, at);
        const list = await users.list({
          busca: user.email,
          status: "TODOS",
          tipo: "TODOS",
          perfilId: null,
          funcionarioId: null,
          pagina: 1,
          pageSize: 10,
        });
        const detail = await users.findDetail(user.id);
        expect(list.total).toBe(1);
        expect(presentUsuario(list.items[0]).ultimoLogin).toBe(
          at?.toISOString() ?? null,
        );
        expect(presentUsuarioDetail(detail!).ultimoLogin).toBe(
          at?.toISOString() ?? null,
        );
      }
    });
  });

  it("conexões concorrentes e gravação atrasada preservam o maior instante", async () => {
    await withUser(async (user) => {
      const older = new Date("2026-11-13T13:00:00Z");
      const newer = new Date("2026-11-13T14:00:00Z");
      let arrived = 0;
      let release!: () => void;
      const ready = new Promise<void>((resolve) => {
        release = resolve;
      });
      const pids = await Promise.all(
        [newer, older].map((at) =>
          prismaTest.$transaction(async (tx) => {
            const [connection] = await tx.$queryRaw<
              Array<{ pid: number }>
            >`SELECT pg_backend_pid() AS pid`;
            if (++arrived === 2) release();
            await ready;
            await new PrismaUltimoLoginRepository(tx).registrar(user.id, at);
            return connection.pid;
          }),
        ),
      );
      expect(new Set(pids).size).toBe(2);
      await new PrismaUltimoLoginRepository(prismaTest).registrar(
        user.id,
        older,
      );
      expect(
        (await prismaTest.usuario.findUniqueOrThrow({ where: { id: user.id } }))
          .ultimoLogin,
      ).toEqual(newer);
    });
  });

  it("login autorizado registra, mas consultar novamente a sessão não atualiza", async () => {
    await withUser(async (user) => {
      const claims = {
        sub: user.authUserId,
        email: user.email,
        app_metadata: { funcionario_id: user.funcionarioId },
      };
      const gateway = {
        getClaims: vi.fn().mockResolvedValue(claims),
        signInWithPassword: vi.fn().mockResolvedValue(claims),
        signOutCurrent: vi.fn(),
      };
      const resolver = new ResolveSessionAccessService(
        new PrismaSessionAccessRepository(prismaTest),
        gateway,
      );
      const recorder = new RegistrarUltimoLoginService(
        new PrismaUltimoLoginRepository(prismaTest),
        vi.fn(),
      );
      expect(
        await executarLogin(
          { email: user.email, senha: "sintetica" },
          {
            signInWithPassword: gateway.signInWithPassword,
            resolveAccess: (claimsVerificadas) =>
              resolver.execute({ iniciarSessao: true, claimsVerificadas }),
            registrarUltimoLogin: (id) => recorder.execute(id),
          },
        ),
      ).toEqual({ status: "REDIRECIONAR", destino: "/portais" });
      const first = await prismaTest.usuario.findUniqueOrThrow({
        where: { id: user.id },
      });
      expect(first.ultimoLogin).toBeInstanceOf(Date);
      await resolver.execute();
      await resolver.execute({ iniciarSessao: false });
      expect(
        (await prismaTest.usuario.findUniqueOrThrow({ where: { id: user.id } }))
          .ultimoLogin,
      ).toEqual(first.ultimoLogin);
    });
  });
});
