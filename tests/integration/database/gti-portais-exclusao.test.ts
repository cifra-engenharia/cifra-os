import { afterAll, expect, it, vi } from "vitest";
import { prismaTest as db } from "@/core/database/prisma-test";
import { acquirePerfisLock } from "@/modules/admin/perfis/perfis-lock";
import { PortalRepository } from "@/modules/gti/portais.repository";
import { permissoesExclusao } from "@/modules/gti/portais.service";
import { createFuncionarioPessoaData } from "../funcionario-fixtures";

const repo = new PortalRepository(db);
afterAll(() => db.$disconnect());

it("remove o portal ativo e seus vínculos, registra auditoria e invalida a revisão dos perfis", async () => {
  const chave = crypto.randomUUID();
  const usuario = await db.usuario.create({
    data: {
      funcionario: {
        create: {
          ...createFuncionarioPessoaData(),
          cpf: BigInt("0x" + chave.replaceAll("-", "").slice(0, 12))
            .toString()
            .slice(-11)
            .padStart(11, "0"),
        },
      },
      authUserId: chave,
      email: chave + "@example.test",
      status: "ATIVO",
    },
  });
  try {
    const gestor = await db.perfil.create({
      data: {
        nome: `${chave} Gestor`,
        usuarios: { create: { usuarioId: usuario.id } },
        permissoes: {
          create: permissoesExclusao.map((codigo) => ({
            permissao: { connect: { codigo } },
          })),
        },
      },
    });
    const perfil = await db.perfil.create({
      data: { nome: chave, versaoAcessos: 1 },
    });
    const nomePortal = chave + " contato@example.test";
    const portal = await db.portal.create({
      data: {
        nome: nomePortal,
        tipo: "LINKS_FORMULARIOS",
        ativo: true,
        versao: 2,
        versaoAcessos: 1,
        descricaoCurta: "Portal sintético",
        responsavelId: usuario.id,
        locais: { create: { uf: "PE", area: "OPERACIONAL" } },
        itens: {
          create: { nome: "Painel", posicao: 1, urlAcesso: "endereço interno" },
        },
        perfis: { create: { perfilId: perfil.id } },
      },
    });
    const versoes = { versao: 2, versaoAcessos: 1 };
    let tentativaSemPermissao: Promise<unknown> | undefined;
    await db.$transaction(async (tx) => {
      await acquirePerfisLock(tx);
      await tx.perfil.update({
        where: { id: gestor.id },
        data: { ativo: false },
      });
      tentativaSemPermissao = repo
        .excluir(portal.id, versoes, usuario.id, chave)
        .catch((error: unknown) => error);
      await vi.waitFor(
        async () => {
          const [bloqueio] = await tx.$queryRaw<{ aguardando: boolean }[]>`
          SELECT EXISTS (
            SELECT 1 FROM pg_locks
            WHERE locktype = 'advisory' AND NOT granted
              AND pg_backend_pid() = ANY(pg_blocking_pids(pid))
          ) AS aguardando`;
          expect(bloqueio.aguardando).toBe(true);
        },
        { timeout: 2_000 },
      );
    });
    await expect(tentativaSemPermissao).resolves.toMatchObject({
      code: "ACCESS_DENIED",
    });
    await db.perfil.update({ where: { id: gestor.id }, data: { ativo: true } });
    for (const desatualizada of [
      { versao: 1, versaoAcessos: 1 },
      { versao: 2, versaoAcessos: 0 },
    ]) {
      await expect(
        repo.excluir(portal.id, desatualizada, usuario.id, chave),
      ).rejects.toMatchObject({ status: 409 });
    }
    await expect(
      repo.excluir(portal.id, versoes, usuario.id, "x".repeat(101)),
    ).rejects.toMatchObject({ code: "P2000" });
    expect(await db.portal.count({ where: { id: portal.id } })).toBe(1);
    expect(
      await db.perfil.findUnique({ where: { id: perfil.id } }),
    ).toMatchObject({ versaoAcessos: 1 });
    expect(
      await db.portalPerfil.count({ where: { portalId: portal.id } }),
    ).toBe(1);

    const resultados = await Promise.allSettled([
      repo.excluir(portal.id, versoes, usuario.id, chave),
      repo.excluir(portal.id, versoes, usuario.id, chave),
    ]);
    expect(resultados).toContainEqual({
      status: "fulfilled",
      value: { id: portal.id },
    });
    expect(resultados).toContainEqual(
      expect.objectContaining({
        status: "rejected",
        reason: expect.objectContaining({ status: 404 }),
      }),
    );
    expect(await db.portal.count({ where: { id: portal.id } })).toBe(0);
    expect(await db.portalItem.count({ where: { portalId: portal.id } })).toBe(
      0,
    );
    expect(await db.portalLocal.count({ where: { portalId: portal.id } })).toBe(
      0,
    );
    expect(
      await db.portalPerfil.count({ where: { portalId: portal.id } }),
    ).toBe(0);
    expect(
      await db.perfil.findUnique({ where: { id: perfil.id } }),
    ).toMatchObject({ versaoAcessos: 2 });

    const eventos = await db.auditoria.findMany({
      where: { entidadeId: portal.id },
    });
    expect(eventos).toHaveLength(1);
    expect(eventos[0]).toMatchObject({
      modulo: "GTI",
      acao: "EXCLUIR",
      requestId: chave,
      usuarioId: usuario.id,
      versaoEntidade: 3,
      dadosAnteriores: {
        nome: chave + " [oculto]",
        ativo: true,
        perfisRemovidos: [perfil.id],
      },
    });
    expect(JSON.stringify(eventos[0])).not.toMatch(
      /endereço interno|example\.test/,
    );
  } finally {
    await db.auditoria.deleteMany({ where: { requestId: chave } });
    await db.portal.deleteMany({
      where: { nome: { in: [chave, chave + " contato@example.test"] } },
    });
    await db.perfil.deleteMany({
      where: { nome: { in: [chave, `${chave} Gestor`] } },
    });
    await db.usuario.delete({ where: { id: usuario.id } });
    await db.funcionario.delete({ where: { id: usuario.funcionarioId! } });
  }
});
