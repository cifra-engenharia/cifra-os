import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { applicationPoolConfig } from "@/core/database/prisma-pool";
import { afterAll, expect, it } from "vitest";
import { PortalRepository } from "@/modules/gti/portais.repository";
import { portalRascunhoSchema } from "@/modules/gti/portal-rascunho";
import { createFuncionarioPessoaData } from "../funcionario-fixtures";

const connectionString = process.env.TEST_DATABASE_URL!;
const client = new PrismaClient({
  adapter: new PrismaPg(applicationPoolConfig(connectionString, "test"), {
    schema: "test",
  }),
});

afterAll(() => client.$disconnect());

it("atende mais de 15 consultas simultâneas com no máximo uma conexão por instância", async () => {
  const queries = Array.from(
    { length: 20 },
    () =>
      client.$queryRaw<
        { pid: number }[]
      >`SELECT pg_backend_pid() AS pid FROM pg_sleep(0.05)`,
  );
  const results = await Promise.all(queries);
  expect(new Set(results.map(([row]) => row.pid)).size).toBe(1);
  expect(results).toHaveLength(20);
  const firstPid = results[0][0].pid;
  await new Promise((resolve) => setTimeout(resolve, 1_300));
  const [{ pid: nextPid }] = await client.$queryRaw<
    { pid: number }[]
  >`SELECT pg_backend_pid() AS pid`;
  expect(nextPid).not.toBe(firstPid);
});

it("abre o cadastro de edição durante uma gravação sem expor conteúdo parcial", async () => {
  const key = crypto.randomUUID();
  const repo = new PortalRepository(client);
  const user = await client.usuario.create({
    data: {
      authUserId: key,
      email: `${key}@example.test`,
      status: "ATIVO",
      funcionario: {
        create: {
          ...createFuncionarioPessoaData(),
          cpf: BigInt(`0x${key.replaceAll("-", "").slice(0, 12)}`)
            .toString()
            .slice(-11)
            .padStart(11, "0"),
        },
      },
    },
  });
  const dados = portalRascunhoSchema.parse({
    nome: key,
    tipo: "LINKS_FORMULARIOS",
    itens: Array.from({ length: 25 }, (_, i) => ({
      nome: `Item ${i + 1}`,
      urlAcesso: "https://example.test",
    })),
  });
  try {
    const created = await repo.salvar(dados, user.id, key);
    const reads = Array.from({ length: 20 }, () => repo.obter(created.id));
    const write = repo.salvar(
      { ...dados, descricaoCurta: "Editado" },
      user.id,
      key,
      { id: created.id, versao: created.versao },
    );
    const [views, updated] = await Promise.all([Promise.all(reads), write]);
    expect(views.every((view) => view.itens.length === 25)).toBe(true);
    expect(updated.versao).toBe(created.versao + 1);
    expect((await repo.obter(created.id)).descricaoCurta).toBe("Editado");
    expect(
      await client.auditoria.count({ where: { entidadeId: created.id } }),
    ).toBe(2);
  } finally {
    await client.auditoria.deleteMany({ where: { requestId: key } });
    await client.portal.deleteMany({ where: { nome: key } });
    await client.usuario.delete({ where: { id: user.id } });
    await client.funcionario.delete({ where: { id: user.funcionarioId! } });
  }
});
