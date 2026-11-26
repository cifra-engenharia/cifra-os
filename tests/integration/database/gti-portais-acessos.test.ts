import { PortalHistoricoRepository } from "@/modules/gti/portal-historico.repository";
import { afterAll, expect, it } from "vitest";
import { prismaTest as db } from "@/core/database/prisma-test";
import { PortalAcessosRepository } from "@/modules/gti/portal-acessos.repository";
import { gerenciarAcessos } from "@/modules/gti/portal-acessos.service";
import { createFuncionarioPessoaData } from "../funcionario-fixtures";

const repo = new PortalAcessosRepository(db);
afterAll(() => db.$disconnect());

it("preserva a concessão de outra tela e mantém acessos, versões e auditoria na mesma transação", async () => {
  const chave = crypto.randomUUID();
  const usuario = await db.usuario.create({
    data: {
      funcionario: {
        create: {
          ...createFuncionarioPessoaData(),
          cpf: BigInt("0x" + chave.slice(0, 8) + chave.slice(9, 13))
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
  const portal = await db.portal.create({
    data: {
      nome: chave,
      tipo: "PAINEIS_BI",
      locais: { create: { uf: "PE", area: "OPERACIONAL" } },
    },
  });
  const segundoPortal = await db.portal.create({
    data: {
      nome: chave + " Painel",
      tipo: "PAINEIS_BI",
      locais: { create: { uf: "AL", area: "COMERCIAL" } },
    },
  });
  const perfilA = await db.perfil.create({ data: { nome: chave + " A" } });
  const perfilB = await db.perfil.create({ data: { nome: chave + " B" } });
  const gestor = await db.perfil.create({
    data: {
      nome: chave + " Gestor",
      usuarios: { create: { usuarioId: usuario.id } },
      permissoes: {
        create: { permissao: { connect: { codigo: gerenciarAcessos } } },
      },
    },
  });
  const porPortal = { eixo: "portal", id: portal.id } as const;
  const porPerfil = { eixo: "perfil", id: perfilB.id } as const;
  const salvar = (
    alvo: typeof porPortal | typeof porPerfil,
    versao: number,
    adicionar: string[],
    remover: string[],
  ) =>
    repo.salvar(
      alvo,
      {
        versao,
        adicionar,
        remover,
        portais: [{ id: portal.id, versao: portal.versao }],
      },
      usuario.id,
      chave,
    );

  try {
    await salvar(porPortal, 0, [perfilA.id], []);
    const previaPortal = await repo.obter(porPortal, true);
    const previaPerfil = await repo.obter(porPerfil, true);
    await salvar(porPerfil, previaPerfil.versao, [portal.id], []);
    await expect(
      salvar(porPortal, previaPortal.versao, [], [perfilA.id]),
    ).rejects.toMatchObject({ status: 409 });

    expect(await repo.obter(porPortal, false)).toMatchObject({
      versao: 2,
      opcoes: [
        { id: perfilA.id, vinculado: true },
        { id: perfilB.id, vinculado: true },
      ],
    });
    expect(await repo.obter(porPerfil, false)).toMatchObject({
      versao: 1,
      opcoes: [{ id: portal.id, vinculado: true }],
    });
    expect(await db.auditoria.count({ where: { requestId: chave } })).toBe(2);

    const versoesPortais = [portal, segundoPortal].map(({ id, versao }) => ({
      id,
      versao,
    }));
    const mover = {
      versao: 1,
      adicionar: [segundoPortal.id],
      remover: [portal.id],
      portais: versoesPortais,
    };

    await db.perfil.update({
      where: { id: perfilB.id },
      data: { ativo: false },
    });
    await expect(
      repo.salvar(porPerfil, mover, usuario.id, chave),
    ).rejects.toThrow("perfis ativos");
    expect((await repo.obter(porPerfil, true)).opcoes).toMatchObject([
      { id: portal.id, vinculado: true },
    ]);
    await db.perfil.update({
      where: { id: perfilB.id },
      data: { ativo: true },
    });

    await expect(
      repo.salvar(porPerfil, mover, usuario.id, "x".repeat(101)),
    ).rejects.toMatchObject({ code: "P2000" });
    expect(await repo.obter(porPerfil, false)).toMatchObject({
      versao: 1,
      opcoes: [{ id: portal.id }],
    });
    expect((await repo.obter(porPortal, false)).versao).toBe(2);
    expect(
      (await repo.obter({ eixo: "portal", id: segundoPortal.id }, false))
        .versao,
    ).toBe(0);
    expect(await db.auditoria.count({ where: { requestId: chave } })).toBe(2);

    const correlacao = chave + "-perfil";
    expect(await repo.salvar(porPerfil, mover, usuario.id, correlacao)).toEqual(
      { versao: 3 },
    );
    expect(await repo.obter(porPerfil, false)).toMatchObject({
      versao: 3,
      opcoes: [{ id: segundoPortal.id }],
    });
    expect((await repo.obter(porPortal, false)).versao).toBe(3);
    expect(
      (await repo.obter({ eixo: "portal", id: segundoPortal.id }, false))
        .versao,
    ).toBe(1);
    const eventos = await db.auditoria.findMany({
      where: { requestId: correlacao },
    });
    expect(eventos).toHaveLength(2);
    const historico = await new PortalHistoricoRepository(db).consultar(
      portal.id,
      1,
    );
    expect(
      historico?.eventos.find((evento) => evento.correlacao === correlacao),
    ).toMatchObject({
      titulo: "Acessos atualizados",
      revisaoAcessos: true,
      versao: 3,
      mudancas: expect.arrayContaining([
        { campo: "Perfis revogados", antes: perfilB.nome },
        { campo: "Locais na operação", depois: "Pernambuco · Operacional" },
      ]),
    });
    expect(eventos).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          entidadeId: portal.id,
          usuarioId: usuario.id,
          versaoEntidade: 3,
          dadosAnteriores: { perfisRemovidos: [perfilB.id] },
          dadosNovos: {
            perfisAdicionados: [],
            locais: [{ uf: "PE", area: "OPERACIONAL" }],
          },
        }),
        expect.objectContaining({
          entidadeId: segundoPortal.id,
          usuarioId: usuario.id,
          versaoEntidade: 1,
          dadosAnteriores: { perfisRemovidos: [] },
          dadosNovos: {
            perfisAdicionados: [perfilB.id],
            locais: [{ uf: "AL", area: "COMERCIAL" }],
          },
        }),
      ]),
    );

    await db.portal.update({
      where: { id: portal.id },
      data: { versao: { increment: 1 } },
    });
    await expect(salvar(porPortal, 3, [], [perfilA.id])).rejects.toMatchObject({
      status: 409,
    });

    await db.perfil.update({
      where: { id: perfilB.id },
      data: { ativo: false },
    });
    const revogar = {
      versao: 3,
      adicionar: [],
      remover: [segundoPortal.id],
      portais: [versoesPortais[1]],
    };
    expect(
      (await repo.listarPerfis()).some(({ id }) => id === perfilB.id),
    ).toBe(true);
    await db.perfilPermissao.deleteMany({ where: { perfilId: gestor.id } });
    await expect(
      repo.salvar(porPerfil, revogar, usuario.id, chave),
    ).rejects.toMatchObject({ code: "ACCESS_DENIED" });
    await db.perfilPermissao.create({
      data: {
        perfil: { connect: { id: gestor.id } },
        permissao: { connect: { codigo: gerenciarAcessos } },
      },
    });
    await repo.salvar(porPerfil, revogar, usuario.id, chave);
    expect(await repo.obter(porPerfil, true)).toMatchObject({
      versao: 4,
      opcoes: [],
    });
    expect(
      (await repo.listarPerfis()).some(({ id }) => id === perfilB.id),
    ).toBe(false);

    await db.perfil.update({
      where: { id: perfilB.id },
      data: { ativo: true },
    });
    const mesmaPrevia = {
      remover: [],
      portais: [{ id: portal.id, versao: portal.versao + 1 }],
    };
    const disputa = await Promise.allSettled([
      repo.salvar(
        porPortal,
        { ...mesmaPrevia, versao: 3, adicionar: [perfilB.id] },
        usuario.id,
        chave,
      ),
      repo.salvar(
        porPerfil,
        { ...mesmaPrevia, versao: 4, adicionar: [portal.id] },
        usuario.id,
        chave,
      ),
    ]);
    expect(
      disputa.filter((resultado) => resultado.status === "fulfilled"),
    ).toHaveLength(1);
    expect(
      disputa.find((resultado) => resultado.status === "rejected"),
    ).toMatchObject({ reason: { status: 409 } });
    expect(await repo.obter(porPortal, false)).toMatchObject({
      versao: 4,
      opcoes: [{ id: perfilA.id }, { id: perfilB.id }],
    });
    expect(await repo.obter(porPerfil, false)).toMatchObject({
      versao: 5,
      opcoes: [{ id: portal.id }],
    });
  } finally {
    const ids = [portal.id, segundoPortal.id];
    await db.auditoria.deleteMany({
      where: { entidadeId: { in: ids }, modulo: "GTI" },
    });
    await db.portal.deleteMany({ where: { id: { in: ids } } });
    await db.perfil.deleteMany({
      where: { id: { in: [perfilA.id, perfilB.id, gestor.id] } },
    });
    await db.usuario.delete({ where: { id: usuario.id } });
    await db.funcionario.delete({ where: { id: usuario.funcionarioId! } });
  }
});
