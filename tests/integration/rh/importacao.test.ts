import { randomUUID, randomBytes, randomInt } from "node:crypto";
import { selecionar } from "@/modules/rh/funcionarios/importacao/arquivo";
import { colunas } from "@/modules/rh/funcionarios/importacao/tipos";
import { expect, it, afterEach, afterAll } from "vitest";
import { prismaTest as db } from "@/core/database/prisma-test";
import { createFuncionarioPessoaData } from "../funcionario-fixtures";
import { importar } from "@/modules/rh/funcionarios/importacao/importacao.service";
import { PrismaFuncionarioRepository } from "@/modules/rh/funcionarios/funcionarios.repository";
import {
  consultar,
  transacao,
} from "@/modules/rh/funcionarios/importacao/importacao.repository";
import { isValidCpf } from "@/core/forms/cpf";
const secret = randomBytes(32);
const prefix = randomUUID();
const ids: string[] = [];
function cpf() {
  const start = String(randomInt(100000000, 999999999));
  return Array.from(
    { length: 100 },
    (_, i) => start + String(i).padStart(2, "0"),
  ).find(isValidCpf)!;
}
async function setup() {
  const pessoa = await db.funcionario.create({
    data: { ...createFuncionarioPessoaData(), nome: prefix, cpf: cpf() },
  });
  const user = await db.usuario.create({
    data: {
      authUserId: randomUUID(),
      funcionarioId: pessoa.id,
      email: randomUUID() + "@cifraengenharia.com.br",
      tipoUsuario: "REGULAR",
      status: "ATIVO",
    },
  });
  ids.push(user.id);
  const documento = cpf();
  const linha = (codigo: string, inicio: string, fim = "") => [
    prefix + codigo,
    prefix,
    "",
    "",
    "",
    "",
    "",
    "",
    "01234000",
    "Feminino",
    "Não",
    "15/03/1990",
    inicio,
    fim,
    "",
    "",
    "",
    "",
    documento,
    "",
  ];
  const rows = [
    linha("2", "01/01/2025"),
    linha("1", "01/01/2020", "31/12/2024"),
    linha("3", "inválida"),
  ].map((valores, i) => ({ numero: i + 2, valores }));
  const run = (
    token?: string,
    usuarioId = user.id,
    ignorarPrazoExperiencia = false,
  ) =>
    importar(db, selecionar([{ numero: 1, valores: colunas }, ...rows]), {
      usuarioId,
      secret,
      nome: "teste.csv",
      ignorarPrazoExperiencia,
      token,
    });
  return { run, documento, rows };
}
afterEach(async () => {
  const where = { usuarioId: { in: ids } };
  await db.auditoria.deleteMany({ where });
  await db.itemImportacaoFuncionario.deleteMany({
    where: { importacao: where },
  });
  await db.importacaoFuncionario.deleteMany({ where });
  await db.usuario.deleteMany({ where: { id: { in: ids } } });
  const links = { codigo: { startsWith: prefix } };
  await db.movimentacaoFuncionario.deleteMany({ where: { vinculo: links } });
  await db.vinculoFuncionario.deleteMany({ where: links });
  await db.cargo.deleteMany({ where: { nome: prefix } });
  await db.funcionario.deleteMany({ where: { nome: prefix } });
});
afterAll(() => db.$disconnect());
it("ignora só o prazo em dias, preserva o cadastrado e exige a mesma opção na confirmação", async () => {
  const { run, rows } = await setup();
  const valores = rows[0].valores;
  valores[14] = "45";
  const previa = await run();
  await expect(run(previa.token, undefined, true)).rejects.toMatchObject({
    status: 409,
  });
  await run(previa.token);
  valores[14] = "inválido";
  valores[15] = "15/02/2025";
  valores[16] = "30";
  valores[17] = "17/03/2025";
  expect((await run()).linhas[0].acao).toBe("Erro");
  const nova = await run(undefined, undefined, true);
  expect(nova.linhas[0].acao).toBe("Atualização");
  await run(nova.token, undefined, true);
  expect(
    await db.vinculoFuncionario.findUniqueOrThrow({
      where: { codigo: prefix + "2" },
    }),
  ).toMatchObject({
    prazoExperienciaDias: 45,
    fimPrazoExperiencia: new Date("2025-02-15"),
    prorrogacaoDias: 30,
    fimProrrogacao: new Date("2025-03-17"),
  });
  valores[16] = "366";
  expect((await run(undefined, undefined, true)).linhas[0].celula?.campo).toBe(
    "Prorrogação",
  );
});
it("deixa admissões sem cargo e preserva o cargo vinculado depois pelo RH", async () => {
  const { run, rows } = await setup();
  const cargo = await db.cargo.create({
    data: { nome: prefix, categoria: "OPERACIONAL", ativo: true },
  });
  rows[0].valores[19] = cargo.nome;
  const previa = await run();
  expect(previa.token).toBeTruthy();
  await run(previa.token);
  const vinculo = await db.vinculoFuncionario.findUniqueOrThrow({
    where: { codigo: prefix + "2" },
  });
  const where = { vinculoId: vinculo.id };
  expect(
    (await db.movimentacaoFuncionario.findFirstOrThrow({ where })).cargoId,
  ).toBeNull();
  await db.movimentacaoFuncionario.updateMany({
    where,
    data: { cargoId: cargo.id },
  });
  rows[0].valores[19] = "Cargo inexistente";
  rows[0].valores[7] = "81912345678";
  const atualizacao = await run();
  expect(atualizacao.linhas[0].acao).toBe("Atualização");
  await run(atualizacao.token);
  expect(
    await db.movimentacaoFuncionario.findMany({
      where,
      select: { cargoId: true },
    }),
  ).toEqual([{ cargoId: cargo.id }]);
});
it("confirma uma única vez sob concorrência, com histórico, itens e auditoria", async () => {
  const { run, documento, rows } = await setup();
  const { token } = await run();
  expect(token).toBeTruthy();
  expect(await db.funcionario.count({ where: { cpf: documento } })).toBe(0);
  await expect(run(token, randomUUID())).rejects.toThrow(/prévia/);
  const resultados = await Promise.allSettled([run(token), run(token)]);
  expect(resultados.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  const pessoa = await db.funcionario.findUniqueOrThrow({
    where: { cpf: documento },
    include: { vinculos: { include: { movimentacoes: true } } },
  });
  expect(pessoa.vinculos).toHaveLength(2);
  expect(pessoa.vinculos.filter((v) => !v.dataDesligamento)).toHaveLength(1);
  expect(
    pessoa.vinculos.flatMap((v) => v.movimentacoes).filter((m) => !m.fimEm),
  ).toHaveLength(1);
  expect(
    await db.itemImportacaoFuncionario.count({
      where: { importacao: { usuarioId: { in: ids } } },
    }),
  ).toBe(3);
  expect(
    await db.auditoria.count({ where: { usuarioId: { in: ids } } }),
  ).toBeGreaterThan(1);
  expect((await run()).token).toBeUndefined();
  rows[0].valores[7] = "81999999999";
  const prev = await run();
  await db.funcionario.update({
    where: { id: pessoa.id },
    data: { versao: { increment: 1 } },
  });
  await expect(run(prev.token)).rejects.toThrow(/prévia/);
  const revisao = await run();
  await run(revisao.token);
  rows[0].valores[7] = "";
  expect((await run()).token).toBeUndefined();
});
it("encerra o vínculo ativo antes da readmissão e protege os dados mais recentes", async () => {
  const { run, rows, documento } = await setup();
  const nova = rows.shift()!;
  rows[0].valores[13] = "";
  await run((await run()).token);
  rows[0].valores[13] = "31/12/2024";
  rows[0].valores[7] = "11111111111";
  nova.valores[7] = "22222222222";
  rows.unshift(nova);
  const previa = await run();
  expect(previa.linhas.map((l) => l.acao)).toEqual([
    "Readmissão",
    "Desligamento",
    "Erro",
  ]);
  await run(previa.token);
  rows.shift();
  rows[0].valores[13] = "";
  expect((await run()).token).toBeUndefined();
  const pessoa = await db.funcionario.findUniqueOrThrow({
    where: { cpf: documento },
    include: { vinculos: true },
  });
  expect(pessoa.celular).toBe("22222222222");
  expect(pessoa.vinculos.filter((v) => !v.dataDesligamento)).toHaveLength(1);
});
it("reverte o lote inteiro se a gravação do relatório falhar", async () => {
  const { run, documento } = await setup();
  const id = randomUUID();
  const { token } = await run(undefined, id);
  await expect(run(token, id)).rejects.toThrow();
  expect(await db.funcionario.count({ where: { cpf: documento } })).toBe(0);
});

it("evita espera entre uma confirmação e cadastros manuais concorrentes", async () => {
  const { rows, run, documento } = await setup();
  const { token } = await run();
  const repo = new PrismaFuncionarioRepository(db);
  const chave = "funcionario:cpf:" + documento;
  await repo.withTransaction(async (tx) => {
    await tx.acquireLocks([chave]);
    await expect(run(token)).rejects.toMatchObject({ status: 409 });
  });
  await transacao(db, async (tx) => {
    await consultar(tx, rows, true);
    await expect(
      repo.withTransaction(async (manual) => manual.acquireLocks([chave])),
    ).rejects.toMatchObject({ code: "IMPORTACAO_EM_ANDAMENTO" });
  });
});
it("confirma planilha grande com erros sem reservar milhares de bloqueios", async () => {
  const { rows, run } = await setup();
  const [novo, anterior, invalido] = rows;
  rows.length = 0;
  const usados = new Set(
    (await db.funcionario.findMany({ select: { cpf: true } })).map(
      (p) => p.cpf,
    ),
  );
  function adicionar(modelo: typeof novo, documento: string) {
    const valores = [...modelo.valores];
    valores[0] = prefix + rows.length;
    valores[18] = documento;
    rows.push({ numero: rows.length + 2, valores });
  }
  for (let i = 0; i < 4081; i++) {
    let documento = cpf();
    while (usados.has(documento)) documento = cpf();
    usados.add(documento);
    if (i < 420) adicionar(anterior, documento);
    adicionar(i < 3817 ? novo : invalido, documento);
  }
  const previa = await run();
  expect(previa.token).toBeTruthy();
  const resultado = await run(previa.token);
  expect(
    await db.itemImportacaoFuncionario.count({
      where: { importacaoId: resultado.lote, resultado: "IMPORTADO" },
    }),
  ).toBe(4237);
  expect(
    await db.itemImportacaoFuncionario.count({
      where: { importacaoId: resultado.lote, resultado: "REJEITADO" },
    }),
  ).toBe(264);
  const bloqueios = await transacao(db, async (tx) => {
    await consultar(tx, rows, true);
    const [registro] = await tx.$queryRaw<
      { total: number }[]
    >`SELECT count(*)::int AS total FROM pg_locks WHERE pid=pg_backend_pid() AND locktype='advisory'`;
    return registro.total;
  });
  expect(bloqueios).toBe(1);
}, 120000);
