import { prismaTest as db } from "@/core/database/prisma-test";
import { runSeed } from "../../../prisma/seed-core";
import { afterAll, expect, it } from "vitest";

afterAll(() => db.$disconnect());

it("prepara as quatro tabelas GTI com segurança por linha", async () => {
  const tables = await db.$queryRaw<
    Array<{ relname: string; relrowsecurity: boolean }>
  >`
    SELECT relname, relrowsecurity FROM pg_class
    WHERE relnamespace = 'test'::regnamespace
      AND relname IN ('portais','portal_itens','portal_locais','portal_perfis')
  `;
  expect(tables).toHaveLength(4);
  expect(tables.every((table) => table.relrowsecurity)).toBe(true);
});

it("garante unicidade sob concorrência e aceita a troca de posições", async () => {
  const nome = crypto.randomUUID();
  const portal = await db.portal.create({ data: { nome, tipo: "PAINEIS_BI" } });
  const portalId = portal.id;
  try {
    await expect(
      db.portal.create({
        data: { nome: ` ${nome.toUpperCase()} `, tipo: "PAINEIS_BI" },
      }),
    ).rejects.toMatchObject({ code: "P2002" });
    const item = { portalId, nome: "Painel", urlAcesso: "painel", posicao: 1 };
    await db.portalItem.create({ data: item });
    await expect(
      db.portalItem.create({ data: { ...item, nome: " painel ", posicao: 2 } }),
    ).rejects.toMatchObject({ code: "P2002" });
    await expect(
      db.portalItem.create({ data: { ...item, nome: "Segundo" } }),
    ).rejects.toMatchObject({ code: "P2002" });
    const segundo = await db.portalItem.create({
      data: { ...item, nome: "Segundo", posicao: 2 },
    });
    await db.$transaction(async (tx) => {
      await tx.$executeRaw`SET CONSTRAINTS portal_itens_portal_id_posicao_key DEFERRED`;
      await tx.portalItem.updateMany({
        where: { portalId, posicao: 1 },
        data: { posicao: 2 },
      });
      await tx.portalItem.update({
        where: { id: segundo.id },
        data: { posicao: 1 },
      });
    });
    const local = { portalId, uf: "PE", area: "OPERACIONAL" } as const;
    await expect(
      db.portalLocal.create({ data: { ...local, uf: "SP" } }),
    ).rejects.toThrow();
    await expect(
      db.$executeRaw`INSERT INTO portal_locais VALUES (${portalId}::uuid,'PE','INVALIDA')`,
    ).rejects.toThrow();
    const perfilId = "78776141-36cb-4143-ad4e-342976604531";
    let posicao = 3;
    for (const criar of [
      () => db.portalLocal.create({ data: local }),
      () => db.portalPerfil.create({ data: { portalId, perfilId } }),
      () =>
        db.portalItem.create({
          data: { ...item, nome: "Terceiro", posicao: posicao++ },
        }),
    ]) {
      const resultados = await Promise.allSettled([criar(), criar()]);
      expect(resultados.filter((r) => r.status === "fulfilled")).toHaveLength(
        1,
      );
      expect(
        resultados.find((r) => r.status === "rejected")?.reason,
      ).toMatchObject({ code: "P2002" });
    }
  } finally {
    await db.portal.delete({ where: { id: portalId } });
  }
});

it("preserva nome, inativação e remoção de permissão na segunda carga", async () => {
  const id = "a51daec2-7755-4d45-be47-dbc33f46601c";
  const editor = await db.perfil.findUniqueOrThrow({
    where: { id },
    include: { permissoes: true },
  });
  const nome = crypto.randomUUID();
  const vinculo = editor.permissoes[0];
  expect(editor.permissoes).toHaveLength(2);
  try {
    await db.perfil.update({ where: { id }, data: { nome, ativo: false } });
    await db.perfilPermissao.delete({
      where: {
        perfilId_permissaoId: {
          perfilId: id,
          permissaoId: vinculo.permissaoId,
        },
      },
    });
    await runSeed(db);
    const personalizado = await db.perfil.findUniqueOrThrow({
      where: { id },
      include: { permissoes: true },
    });
    expect(personalizado).toMatchObject({ nome, ativo: false });
    expect(personalizado.permissoes).toHaveLength(1);
    expect(await db.perfil.count({ where: { nome: editor.nome } })).toBe(0);
  } finally {
    await db.perfil.update({
      where: { id },
      data: { nome: editor.nome, ativo: editor.ativo },
    });
    await db.perfilPermissao.createMany({
      data: [vinculo],
      skipDuplicates: true,
    });
  }
});

it("recusa homônimo de origem desconhecida antes de conceder permissões", async () => {
  const id = "78776141-36cb-4143-ad4e-342976604531";
  const outroId = crypto.randomUUID();
  const perfil = await db.perfil.findUniqueOrThrow({ where: { id } });
  // A troca de ID simula um perfil legado, preservando seus vínculos por cascata.
  await db.perfil.update({
    where: { id },
    data: { id: outroId, nome: ` ${perfil.nome.toUpperCase()} ` },
  });
  try {
    await expect(runSeed(db)).rejects.toThrow(
      "Perfil homônimo de origem desconhecida",
    );
    expect(await db.perfil.count({ where: { id } })).toBe(0);
  } finally {
    await db.perfil.update({
      where: { id: outroId },
      data: { id, nome: perfil.nome },
    });
  }
});

it("desfaz a carga quando um perfil GTI recebe o nome antigo de um perfil legado", async () => {
  const legado = await db.perfil.findUniqueOrThrow({
    where: { nome: "Gestor RH" },
  });
  const id = "a51daec2-7755-4d45-be47-dbc33f46601c";
  const select = {
    descricao: true,
    permissoes: { orderBy: { permissaoId: "asc" as const } },
  };
  const editor = await db.perfil.findUniqueOrThrow({ where: { id } });
  const antes = await db.perfil.findUniqueOrThrow({ where: { id }, select });
  await db.$transaction([
    db.perfil.update({
      where: { id: legado.id },
      data: { nome: crypto.randomUUID() },
    }),
    db.perfil.update({ where: { id }, data: { nome: legado.nome } }),
  ]);
  try {
    await expect(runSeed(db)).rejects.toThrow("Nome de perfil legado ocupado");
    expect(
      await db.perfil.findUniqueOrThrow({ where: { id }, select }),
    ).toEqual(antes);
  } finally {
    await db.$transaction([
      db.perfil.update({ where: { id }, data: { nome: editor.nome } }),
      db.perfil.update({
        where: { id: legado.id },
        data: { nome: legado.nome },
      }),
    ]);
  }
});
