import { randomInt } from "node:crypto";
import { afterAll, expect, it } from "vitest";
import { createFuncionarioPessoaData } from "../funcionario-fixtures";
import { prismaTest as db } from "@/core/database/prisma-test";
import { CatalogoPortaisRepository } from "@/modules/gti/catalogo-portais.repository";
import { LotacaoRepository } from "@/modules/auth/lotacao/lotacao.repository";
import { PortalAcessosRepository } from "@/modules/gti/portal-acessos.repository";
import { gerenciarAcessos } from "@/modules/gti/portal-acessos.service";

const catalogo = new CatalogoPortaisRepository(db);
const acessos = new PortalAcessosRepository(db);
afterAll(() => db.$disconnect());

it("reserva a entrada de Portais para o perfil básico ativo sem permissões de módulos", async () => {
  const id = crypto.randomUUID();
  try {
    await db.usuario.create({
      data: {
        id,
        authUserId: id,
        email: `${id}@example.test`,
        status: "ATIVO",
      },
    });
    expect(await catalogo.possuiApenasPortaisBasicos(id)).toBe(false);
    const basico = await db.perfil.create({
      data: {
        nome: "Portais básicos",
        usuarios: { create: { usuarioId: id } },
      },
    });
    const outro = await db.perfil.create({
      data: { nome: id, ativo: false, usuarios: { create: { usuarioId: id } } },
    });
    expect(await catalogo.possuiApenasPortaisBasicos(id)).toBe(true);
    await db.perfil.update({ where: { id: outro.id }, data: { ativo: true } });
    expect(await catalogo.possuiApenasPortaisBasicos(id)).toBe(false);
    await db.perfil.update({ where: { id: outro.id }, data: { ativo: false } });
    await db.perfil.update({
      where: { id: basico.id },
      data: {
        permissoes: {
          create: { permissao: { connect: { codigo: gerenciarAcessos } } },
        },
      },
    });
    expect(await catalogo.possuiApenasPortaisBasicos(id)).toBe(false);
  } finally {
    await db.perfil.deleteMany({
      where: {
        nome: { in: ["Portais básicos", id] },
        usuarios: { some: { usuarioId: id } },
      },
    });
    await db.usuario.deleteMany({ where: { id } });
  }
});

it("aplica o mesmo escopo à lista e ao detalhe e bloqueia uma nova leitura após revogação", async () => {
  const chave = crypto.randomUUID();
  const responsavelItem = crypto.randomUUID();
  await db.$transaction(
    [
      [chave, "@example.test"],
      [responsavelItem, "@contato.test"],
    ].map(([id, dominio]) =>
      db.usuario.create({
        data: {
          id,
          authUserId: id,
          email: chave + dominio,
          status: "ATIVO",
          funcionario: {
            create: {
              ...createFuncionarioPessoaData(),
              id,
              cpf: String(randomInt(100_000_000_000)).padStart(11, "0"),
            },
          },
        },
      }),
    ),
  );
  const leitor = { usuarioId: chave, tipoUsuario: "REGULAR" } as const;
  const admin = { ...leitor, tipoUsuario: "ADMIN" } as const;
  const pe = { uf: "PE", area: "OPERACIONAL" } as const;
  const al = { uf: "AL", area: "OPERACIONAL" } as const;
  const pi = { uf: "PI", area: "OPERACIONAL" } as const;
  const comercial = { uf: "PE", area: "COMERCIAL" } as const;

  try {
    const gestor = await db.perfil.create({
      data: {
        nome: chave + " gestor",
        usuarios: { create: { usuarioId: chave } },
        permissoes: {
          create: { permissao: { connect: { codigo: gerenciarAcessos } } },
        },
      },
    });
    const acesso = await db.perfil.create({
      data: {
        nome: chave + " acesso",
        usuarios: { create: { usuarioId: chave } },
      },
    });
    const portal = await db.portal.create({
      data: {
        nome: chave,
        tipo: "PAINEIS_BI",
        ativo: true,
        descricaoCurta: "Consulta local",
        imagem: "https://example.test/portal.png",
        responsavelId: chave,
        locais: { create: [pe, al, pi] },
        itens: {
          create: [
            {
              posicao: 2,
              nome: "Segundo",
              urlAcesso: "https://example.test/segundo",
            },
            {
              posicao: 1,
              nome: "Primeiro",
              urlAcesso: "https://example.test/primeiro",
              responsavelId: responsavelItem,
            },
          ],
        },
      },
    });
    const id = portal.id;
    const resumoBusca = { id, nome: chave, imagem: portal.imagem, tipo: portal.tipo };
    const naLista = async (
      local: { uf: string; area: "OPERACIONAL" | "COMERCIAL" } = pe,
    ) =>
      (await catalogo.listar(leitor, local)).filter((item) => item.id === id);

    expect(await naLista()).toEqual([]);
    expect(await catalogo.buscar(leitor, "PE", chave, 5)).toEqual([]);
    expect(await catalogo.obter(leitor, pe, id)).toBeNull();
    expect(await catalogo.obter(leitor, pe, crypto.randomUUID())).toBeNull();
    expect(await catalogo.obter(admin, pe, id)).toMatchObject({ id });
    expect(await catalogo.obter(admin, comercial, id)).toBeNull();

    const alterar = (versao: number, adicionar: string[], remover: string[]) =>
      acessos.salvar(
        { eixo: "portal", id },
        {
          versao,
          adicionar,
          remover,
          portais: [{ id, versao: portal.versao }],
        },
        chave,
        chave,
      );
    await alterar(0, [gestor.id, acesso.id], []);
    expect(await naLista(al)).toEqual([]);
    expect(await catalogo.obter(leitor, al, id)).toBeNull();
    expect(await catalogo.obter(leitor, pe, id)).toBeNull();
    expect(await catalogo.obter(admin, pi, id)).toMatchObject({ id });
    const lotacao = new LotacaoRepository(db);
    await Promise.all([
      lotacao.registrarInicial(chave, "PE", chave),
      lotacao.registrarInicial(chave, "PE", chave),
    ]);
    await lotacao.registrarInicial(chave, "AL", chave);
    expect(await lotacao.obter(chave)).toBe("PE");
    expect(await catalogo.buscar(leitor, "PE", chave.toUpperCase(), 5)).toEqual(
      [{ ...resumoBusca, locais: [pe] }],
    );
    expect(await catalogo.buscar(leitor, "AL", chave, 5)).toEqual([]);
    expect(await catalogo.buscar(leitor, null, chave, 5)).toEqual([]);
    expect(await catalogo.buscar(admin, null, chave, 5)).toEqual([
      { ...resumoBusca, locais: [al, pe, pi] },
    ]);
    expect(await catalogo.buscar(admin, null, chave + "%_", 5)).toEqual([]);
    expect(await db.auditoria.count({
      where: { usuarioId: chave, acao: "INFORMAR_LOTACAO" },
    })).toBe(1);
    expect(await naLista()).toEqual([
      {
        id,
        nome: chave,
        descricaoCurta: "Consulta local",
        imagem: portal.imagem,
        tipo: "PAINEIS_BI",
      },
    ]);
    expect(await naLista(al)).toEqual([]);
    expect(await naLista(pi)).toEqual([]);
    expect(await catalogo.obter(leitor, pi, id)).toBeNull();
    expect(await naLista(comercial)).toEqual([]);
    expect(await catalogo.obter(leitor, comercial, id)).toBeNull();

    await db.usuario.update({
      where: { id: responsavelItem },
      data: { email: chave + "@atual.test" },
    });
    const detalhe = await catalogo.obter(leitor, pe, id);
    expect(detalhe?.itens.map((item) => item.nome)).toEqual([
      "Primeiro",
      "Segundo",
    ]);
    expect(detalhe?.itens[0].responsavel).toEqual({
      nome: "Funcionário de Integração",
      email: chave + "@atual.test",
    });
    expect(detalhe?.itens[1].responsavel).toEqual(detalhe?.responsavel);

    await db.portal.update({ where: { id }, data: { ativo: false } });
    expect(await catalogo.buscar(admin, null, chave, 5)).toEqual([]);
    expect(await catalogo.obter(admin, pe, id)).toBeNull();
    expect(await naLista()).toHaveLength(0);
    await db.portal.update({ where: { id }, data: { ativo: true } });

    await db.perfil.update({
      where: { id: acesso.id },
      data: { ativo: false },
    });
    expect(await catalogo.obter(leitor, pe, id)).toMatchObject({ id });
    await alterar(2, [], [gestor.id]);
    expect(await catalogo.obter(leitor, pe, id)).toBeNull();
    await db.perfil.update({ where: { id: acesso.id }, data: { ativo: true } });
    expect(await catalogo.obter(leitor, pe, id)).toMatchObject({ id });

    await alterar(3, [], [acesso.id]);
    expect(await catalogo.buscar(leitor, "PE", chave, 5)).toEqual([]);
    expect(await naLista()).toEqual([]);
    expect(await catalogo.obter(leitor, pe, id)).toBeNull();
    expect(await catalogo.obter(admin, pe, id)).toMatchObject({ id });
  } finally {
    await db.auditoria.deleteMany({ where: { requestId: chave } });
    await db.portal.deleteMany({ where: { nome: chave } });
    await db.perfil.deleteMany({ where: { nome: { startsWith: chave } } });
    await db.usuario.deleteMany({
      where: { id: { in: [chave, responsavelItem] } },
    });
    await db.funcionario.deleteMany({
      where: { id: { in: [chave, responsavelItem] } },
    });
  }
});
