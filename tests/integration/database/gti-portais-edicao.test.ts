import { createFuncionarioPessoaData } from "../funcionario-fixtures";
import { afterAll, expect, it } from "vitest";
import { prismaTest as db } from "@/core/database/prisma-test";
import { CatalogoPortaisRepository } from "@/modules/gti/catalogo-portais.repository";
import { PortalHistoricoRepository } from "@/modules/gti/portal-historico.repository";
import { PortalRepository } from "@/modules/gti/portais.repository";
import { portalRascunhoSchema } from "@/modules/gti/portal-rascunho";

const repo = new PortalRepository(db);
afterAll(() => db.$disconnect());
it("mantém conteúdo, responsáveis e auditoria consistentes ao editar um rascunho", async () => {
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
  const base = {
    nome: chave + " https:intranet/privado",
    tipo: "PAINEIS_BI",
    responsavelId: usuario.id,
    locais: [{ uf: "PE", area: "OPERACIONAL" }],
    itens: ["Painel A", "Painel B outro@example.test"].map((nome) => ({
      nome,
      urlAcesso: "https://acesso.example.test/privado",
      descricao: "Contato contato@example.test",
      responsavelId: usuario.id,
    })),
  };
  const salvar = (
    dados: unknown,
    edicao?: { id: string; versao: number },
    executor = usuario.id,
  ) => repo.salvar(portalRascunhoSchema.parse(dados), executor, chave, edicao);
  try {
    const criado = await salvar(base);
    const edicao = { id: criado.id, versao: criado.versao };
    expect(criado.ativo).toBe(false);
    expect((await repo.listar()).some((p) => p.id === criado.id)).toBe(true);
    expect(await repo.responsaveis(chave)).toEqual([
      {
        id: usuario.id,
        funcionario: { nome: "Funcionário de Integração" },
        email: usuario.email,
      },
    ]);
    await expect(
      salvar({ ...base, nome: " " + base.nome.toUpperCase() + " " }),
    ).rejects.toMatchObject({ code: "P2002" });
    await expect(
      repo.alterarStatus(criado.id, criado.versao, true, usuario.id, chave),
    ).rejects.toMatchObject({ status: 400 });
    const outro = await salvar({ ...base, nome: "Segundo " + chave });
    await db.usuario.update({
      where: { id: usuario.id },
      data: { status: "INATIVO" },
    });
    expect(await repo.responsaveis(chave)).toHaveLength(0);
    await expect(salvar({ ...base, nome: "Outro " + chave })).rejects.toThrow(
      "ativo",
    );
    await expect(
      salvar(
        { ...base, itens: [{ ...base.itens[0], id: outro.itens[0].id }] },
        edicao,
      ),
    ).rejects.toThrow("pertence");
    const itens = criado.itens
      .map(({ id, nome, urlAcesso, responsavelId }) => ({
        id,
        nome,
        urlAcesso,
        responsavelId,
      }))
      .reverse();
    const alterado = await salvar({ ...base, itens }, edicao);
    expect(alterado.itens.map((i) => i.id)).toEqual(itens.map((i) => i.id));
    expect(alterado.responsavel?.status).toBe("INATIVO");
    await expect(salvar(base, edicao)).rejects.toThrow("Recarregue");
    expect(alterado.itens[0].responsavel?.status).toBe("INATIVO");
    const atual = { ...edicao, versao: alterado.versao };
    await expect(
      salvar({ ...base, itens: [] }, atual, crypto.randomUUID()),
    ).rejects.toMatchObject({ code: "P2003" });
    const final = await salvar(
      {
        ...base,
        itens: itens.map((item) => ({
          ...item,
          nome: item.nome.replace("outro@example.test", "novo@example.test"),
          horario: "https:/intranet/horarios",
          descricao: "Novo contato novo@example.test",
          urlBase: "https://base.example.test/dados",
        })),
        descricaoCurta: "Ajuste acesso@example.test",
        nome: chave + " https:intranet/alterado",
      },
      atual,
    );
    const evento = await db.auditoria.findFirstOrThrow({
      where: { entidadeId: final.id, versaoEntidade: final.versao },
    });
    expect(evento.camposAlterados).toEqual(
      expect.arrayContaining(["descricaoCurta", "itens"]),
    );
    expect(evento.dadosNovos).toMatchObject({
      nome: chave + " [oculto]",
      itens: [{ posicao: 1 }, { posicao: 2 }],
    });
    const eventos = await db.auditoria.findMany({
      where: { modulo: "GTI", entidade: "PORTAL", entidadeId: final.id },
    });
    expect(JSON.stringify(eventos)).not.toMatch(
      /intranet|example\.test|descricaoCurta":\s*"Ajuste/,
    );
    expect(final.descricaoCurta).toBe("Ajuste acesso@example.test");
    expect(final.itens[0].horario).toBe("https:/intranet/horarios");
    expect(evento.dadosNovos).toMatchObject({
      itensCamposAlterados: expect.arrayContaining([
        {
          id: final.itens[0].id,
          campos: ["descricao", "horario", "urlBase", "nome"],
        },
      ]),
    });
    const consulta = await new PortalHistoricoRepository(db).consultar(
      final.id,
      1,
    );
    expect(consulta?.eventos[0]?.mudancas).toEqual(
      expect.arrayContaining([
        { campo: "Descrição curta" },
        { campo: "Nome" },
        { campo: "Nome de Painel B [oculto]" },
        { campo: "Horário de Painel B [oculto]" },
        { campo: "Endereço da base de Painel B [oculto]" },
      ]),
    );
    expect(final.itens.map((i) => i.id)).toEqual(itens.map((i) => i.id));
    expect(
      await db.auditoria.count({
        where: { entidadeId: criado.id, modulo: "GTI" },
      }),
    ).toBe(3);
    const publicar = (versao: number, ativo: boolean) =>
      repo.alterarStatus(final.id, versao, ativo, usuario.id, chave);
    const publicado = await publicar(final.versao, true);
    expect(publicado.aviso).toBe("Nenhum perfil possui acesso");
    const revisao = { id: final.id, versao: publicado.versao };
    for (const falta of [
      { itens: [] },
      { locais: [] },
      { descricaoCurta: "" },
    ]) {
      await expect(
        salvar(
          { ...base, itens, descricaoCurta: "Publicado", ...falta },
          revisao,
        ),
      ).rejects.toMatchObject({ status: 400 });
    }
    const atualizado = await salvar(
      { ...base, itens, descricaoCurta: "Publicado", responsavelId: null },
      revisao,
    );
    expect(atualizado.ativo).toBe(true);
    expect(atualizado.responsavelId).toBeNull();
    const emailAvulso = "responsavel-externo@example.test";
    const comEmail = await salvar(
      {
        ...base,
        itens,
        descricaoCurta: "Publicado",
        responsavelId: null,
        responsavelEmail: emailAvulso,
      },
      { id: final.id, versao: atualizado.versao },
    );
    expect(comEmail.responsavelId).toBeNull();
    expect((await repo.obter(final.id)).responsavelEmail).toBe(emailAvulso);
    const detalhe = await new CatalogoPortaisRepository(db).obter(
      { usuarioId: usuario.id, tipoUsuario: "ADMIN" },
      { uf: "PE", area: "OPERACIONAL" },
      final.id,
    );
    expect(detalhe?.responsavel?.email).toBe(emailAvulso);
    const auditoria = await new PortalHistoricoRepository(db).consultar(
      final.id,
      1,
    );
    expect(auditoria?.eventos[0]?.mudancas).toContainEqual({
      campo: "E-mail do responsável",
    });
    expect(
      JSON.stringify(
        await db.auditoria.findMany({ where: { entidadeId: final.id } }),
      ),
    ).not.toContain(emailAvulso);

    const edicaoLegada = await salvar(
      {
        ...base,
        itens,
        descricaoCurta: "Atualizado sem o campo novo",
        responsavelId: null,
      },
      { id: final.id, versao: comEmail.versao },
    );
    expect(edicaoLegada.responsavelEmail).toBe(emailAvulso);
    const semContato = await salvar(
      {
        ...base,
        itens,
        descricaoCurta: "Publicado",
        responsavelId: null,
        responsavelEmail: null,
      },
      { id: final.id, versao: edicaoLegada.versao },
    );
    expect(semContato.ativo).toBe(true);
    expect(semContato.responsavelEmail).toBeNull();

    const perfil = await db.perfil.create({ data: { nome: chave } });
    await db.portalPerfil.create({
      data: { portalId: final.id, perfilId: perfil.id },
    });
    const retirado = await publicar(semContato.versao, false);
    await expect(
      salvar(base, { id: final.id, versao: edicaoLegada.versao }),
    ).rejects.toMatchObject({ status: 409 });
    expect((await repo.obter(final.id)).ativo).toBe(false);
    expect(await publicar(retirado.versao, true)).toMatchObject({
      ativo: true,
      aviso: null,
    });
    const versao = retirado.versao + 1;
    const disputa = await Promise.allSettled([
      publicar(versao, false),
      salvar(
        {
          ...base,
          itens,
          descricaoCurta: "Concorrente",
          responsavelId: null,
          responsavelEmail: emailAvulso,
        },
        { id: final.id, versao },
      ),
    ]);
    expect(disputa.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(disputa.find((r) => r.status === "rejected")).toMatchObject({
      reason: { status: 409 },
    });
    expect((await repo.obter(final.id)).versao).toBe(versao + 1);
  } finally {
    await db.auditoria.deleteMany({ where: { requestId: chave } });
    await db.portal.deleteMany({ where: { nome: { contains: chave } } });
    await db.perfil.deleteMany({ where: { nome: chave } });
    await db.usuario.delete({ where: { id: usuario.id } });
    await db.funcionario.delete({ where: { id: usuario.funcionarioId! } });
  }
});
