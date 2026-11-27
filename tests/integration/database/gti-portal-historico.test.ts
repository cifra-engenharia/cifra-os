import { afterAll, expect, it } from "vitest";
import { prismaTest as db } from "@/core/database/prisma-test";
import { PortalHistoricoRepository } from "@/modules/gti/portal-historico.repository";
import { PortalRepository } from "@/modules/gti/portais.repository";
import { portalRascunhoSchema } from "@/modules/gti/portal-rascunho";

import { createFuncionarioPessoaData } from "../funcionario-fixtures";

const historico = new PortalHistoricoRepository(db);
afterAll(() => db.$disconnect());

it("pagina em ordem estável e isola por módulo, entidade e portal", async () => {
  const chave = crypto.randomUUID();
  const portalRepo = new PortalRepository(db);
  const usuario = await db.usuario.create({
    data: {
      email: chave + "@example.test",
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
      status: "ATIVO",
    },
  });
  const criado = await portalRepo.salvar(
    portalRascunhoSchema.parse({ nome: chave, tipo: "LINKS_FORMULARIOS" }),
    usuario.id,
    chave,
  );
  const outroId = crypto.randomUUID();
  const base = {
    modulo: "GTI",
    entidade: "PORTAL",
    entidadeId: criado.id,
    acao: "ATIVAR",
    requestId: chave,
    versaoEntidade: 2,
    usuarioId: usuario.id,
    createdAt: new Date("2026-11-26T12:00:00Z"),
    dadosNovos: {
      ativo: true,
      email: "interno@example.test",
      urlAcesso: "https://interno.test/",
    },
  };
  try {
    const alterado = await portalRepo.salvar(
      portalRascunhoSchema.parse({
        nome: chave + " editado",
        tipo: "LINKS_FORMULARIOS",
      }),
      usuario.id,
      chave,
      { id: criado.id, versao: criado.versao },
    );
    await expect(
      portalRepo.salvar(
        portalRascunhoSchema.parse({
          nome: chave + " conflito",
          tipo: "LINKS_FORMULARIOS",
        }),
        usuario.id,
        chave,
        { id: criado.id, versao: criado.versao },
      ),
    ).rejects.toMatchObject({ status: 409 });
    await expect(
      portalRepo.salvar(
        portalRascunhoSchema.parse({
          nome: chave + " falha",
          tipo: "LINKS_FORMULARIOS",
        }),
        crypto.randomUUID(),
        chave,
        { id: criado.id, versao: alterado.versao },
      ),
    ).rejects.toMatchObject({ code: "P2003" });
    expect(await portalRepo.obter(criado.id)).toMatchObject({
      nome: alterado.nome,
      versao: alterado.versao,
    });
    const gravados = await historico.consultar(criado.id, 1);
    expect(gravados?.eventos).toHaveLength(2);
    expect(gravados?.eventos[0]).toMatchObject({
      titulo: "Conteúdo atualizado",
      versao: alterado.versao,
    });

    const ids = Array.from({ length: 21 }, () => crypto.randomUUID())
      .sort()
      .reverse();
    const eventos = ids.map((id) => ({ ...base, id }));
    const perfilLegado = await db.auditoria.create({
      data: { ...base, modulo: "ADMIN", entidade: "PERFIL" },
    });
    await db.auditoria.createMany({
      data: [
        ...eventos,
        { ...base, modulo: "ADMIN" },
        { ...base, entidade: "PERFIL" },
        { ...base, entidadeId: outroId },
      ],
    });
    await db.auditoria.updateMany({
      where: { requestId: chave, acao: { in: ["CRIAR", "ATUALIZAR"] } },
      data: { createdAt: new Date("2026-11-25T12:00:00Z") },
    });
    const primeira = await historico.consultar(criado.id, 1);
    const ultima = await historico.consultar(criado.id, 999999);
    expect(primeira).toMatchObject({ pagina: 1, paginas: 2, total: 23 });
    expect(primeira?.eventos.map(({ id }) => id)).toEqual(ids.slice(0, 20));
    expect(primeira?.eventos[0]).toMatchObject({
      executor: "Funcionário de Integração",
      correlacao: chave,
      titulo: "Portal publicado",
      versao: 2,
      mudancas: [
        expect.objectContaining({ campo: "Situação", depois: "Ativo" }),
      ],
    });
    expect(JSON.stringify(primeira)).not.toMatch(/example\.test|interno\.test/);
    expect(ultima).toMatchObject({ pagina: 2, paginas: 2 });
    expect(ultima?.eventos).toHaveLength(3);
    expect(ultima?.eventos[0].id).toBe(ids[20]);
    expect(await historico.consultar(outroId, 1)).toBeNull();
    expect(
      await db.auditoria.findUnique({ where: { id: perfilLegado.id } }),
    ).toMatchObject({ modulo: "ADMIN", entidade: "PERFIL" });
  } finally {
    await db.auditoria.deleteMany({ where: { requestId: chave } });
    await db.portal.delete({ where: { id: criado.id } });
    await db.usuario.delete({ where: { id: usuario.id } });
    await db.funcionario.delete({ where: { id: usuario.funcionarioId! } });
  }
});
