import { afterAll, it, expect } from "vitest";
import { prismaTest as db } from "@/core/database/prisma-test";
import { createFuncionarioPessoaData } from "../funcionario-fixtures";
import { EnderecoRepository } from "@/modules/enderecos/repository";
const repo = new EnderecoRepository(db);
afterAll(() => db.$disconnect());
it("revalida perfis, publica, audita e preserva vínculos sob disputa", async () => {
  const nome = crypto.randomUUID();
  const usuario = await db.usuario.create({
    data: {
      authUserId: nome,
      email: nome + "@example.test",
      status: "ATIVO",
      funcionario: {
        create: {
          ...createFuncionarioPessoaData(),
          cpf: BigInt("0x" + nome.replaceAll("-", "").slice(0, 12))
            .toString()
            .slice(-11)
            .padStart(11, "0"),
        },
      },
    },
  });
  const usuarioId = usuario.id;
  const dados = {
    nome,
    cep: "52490005",
    logradouro: "Estrada",
    numero: "S/N",
    bairro: "Guabiraba",
    cidade: "Paulista",
    uf: "PE",
    complemento: "",
    mapa: "https://www.google.com/maps/place/Paulista",
    clientes: [] as string[],
    contratos: [] as string[],
  };
  const criar = () => repo.gravar({ acao: "salvar", dados }, usuarioId, nome);
  const perfilId = "0df9fc16-7487-4b5b-8d23-453f8465d299";
  try {
    await expect(criar()).rejects.toMatchObject({ code: "ACCESS_DENIED" });
    await db.usuarioPerfil.create({ data: { usuarioId, perfilId } });
    const { id, versao } = await criar();
    const visivel = async () => (await repo.ativos()).find((v) => v.id === id);
    expect(await visivel()).toBeUndefined();
    const ativar = () =>
      repo.gravar({ acao: "ativar", id, versao }, usuarioId, nome);
    const corrida = await Promise.allSettled([ativar(), ativar()]);
    expect(corrida.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(corrida.find((r) => r.status === "rejected")).toMatchObject({
      reason: { status: 409 },
    });
    expect(await visivel()).toMatchObject({ nome });
    expect(await visivel()).not.toHaveProperty("clientes");
    const cliente = await db.cliente.create({
      data: { nome, nomeNormalizado: nome },
    });
    const contrato = await db.contrato.create({ data: { contrato: nome } });
    dados.clientes = [cliente.id];
    dados.contratos = [contrato.id];
    const salvar = (versao: number, req = nome) =>
      repo.gravar(
        { acao: "salvar", dados, ref: { id, versao } },
        usuarioId,
        req,
      );
    await expect(salvar(2, "x".repeat(110))).rejects.toThrow();
    expect((await repo.obter(id))?.clientes).toHaveLength(0);
    await salvar(2);
    await db.cliente.update({
      where: { id: cliente.id },
      data: { ativo: false },
    });
    await salvar(3);
    expect((await repo.obter(id))?.clientes[0]).toMatchObject({ ativo: false });
    expect((await repo.obter(id))?.contratos).toHaveLength(1);
    await repo.gravar({ acao: "inativar", id, versao: 4 }, usuarioId, nome);
    expect(await visivel()).toBeUndefined();
    await repo.gravar({ acao: "ativar", id, versao: 5 }, usuarioId, nome);
    expect(await repo.historico(id)).toHaveLength(6);
    const excluir = (versao: number, requestId = nome) =>
      repo.gravar(
        { acao: "excluir", id, versao, confirmado: true },
        usuarioId,
        requestId,
      );
    await expect(excluir(5)).rejects.toMatchObject({ status: 409 });
    await expect(excluir(6, "x".repeat(110))).rejects.toThrow();
    expect((await repo.obter(id))?.contratos).toHaveLength(1);
    expect((await repo.obter(id))?.clientes).toHaveLength(1);
    await excluir(6);
    expect(await repo.obter(id)).toBeNull();
    expect(await visivel()).toBeUndefined();
    expect(await db.cliente.count({ where: { id: cliente.id } })).toBe(1);
    expect(await db.contrato.count({ where: { id: contrato.id } })).toBe(1);
    expect(await repo.historico(id)).toHaveLength(7);
    expect((await repo.historico(id))[0].acao).toBe("EXCLUIR");
  } finally {
    await db.auditoria.deleteMany({
      where: {
        entidade: "ENDERECO",
        requestId: nome,
      },
    });
    await db.enderecoCliente.deleteMany({ where: { endereco: { nome } } });
    await db.enderecoContrato.deleteMany({ where: { endereco: { nome } } });
    await db.endereco.deleteMany({ where: { nome } });
    await db.contrato.deleteMany({ where: { contrato: nome } });
    await db.cliente.deleteMany({ where: { nome } });
    await db.usuario.delete({ where: { id: usuarioId } });
    await db.funcionario.delete({ where: { id: usuario.funcionarioId! } });
  }
}, 30000);
