import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { lerArquivo, selecionar } from "./arquivo";
import { planejar } from "./planejar";
import { limiteBytes } from "./tipos";

const original =
  "Código;Nome;e-mail;Logradouro;Endereço;Bairro;Cidade;Telefone;Celular;CEP;Sexo;Deficiência;Data de nascimento;Idade;Data de admissão;Data de desligamento;Prazo de experiência;Fim do prazo de experiência;Prorrogação;Fim da prorrogação;CPF;Centro de custo;Banco/Agência;Conta;Digito;Cargo atual;CBO cargo atual".split(
    ";",
  );
const pasta = "docs/modulos/rh/modelos/";
const cab = readFileSync(pasta + "funcionarios.csv", "utf8")
  .trim()
  .split(";");
const dados = [
  "000342",
  "Ana Exemplo",
  "Rua",
  "das Amostras, 10",
  "Centro",
  "São Paulo",
  "",
  "",
  "01234000",
  "Feminino",
  "Não",
  "15/03/1990",
  "05/01/2025",
  "",
  "45",
  "18/02/2025",
  "45",
  "04/04/2025",
  "01234567890",
  "Supervisora",
];
const expandir = (row: string[]) =>
  original.map((h) => row[cab.indexOf(h)] ?? "IGNORAR");
const csv = (rows: string[][]) =>
  lerArquivo(
    "base.csv",
    Buffer.from(rows.map((r) => r.join(";")).join("\r\n")),
  );
const base = {
  pessoas: [],
  ocupados: [],
};

it("lê CSV com mais de 2.000 registros sem cortar o último", async () => {
  const rows = await csv([cab, ...Array(2001).fill(dados)]);
  expect(rows).toHaveLength(2001);
  expect(rows.at(-1)).toEqual({ numero: 2002, valores: dados.slice(0, 19) });
});

it("aceita exatamente 10 MiB e recusa um byte a mais", async () => {
  const arquivo = Buffer.alloc(10 * 1024 * 1024, " ");
  arquivo.write(cab.join(";") + "\n" + dados.join(";") + "\n");
  expect(limiteBytes).toBe(arquivo.length);
  await expect(lerArquivo("base.csv", arquivo)).resolves.toHaveLength(1);
  await expect(
    lerArquivo("base.csv", Buffer.alloc(limiteBytes + 1)),
  ).rejects.toThrow("10 MiB");
}, 30000);

it("mostra o número original do Excel e identifica fórmulas sem expor colunas ignoradas", () => {
  const rows = selecionar(
    [
      original,
      ...["\u0001123", "\0"].map((cpf) => {
        const row = expandir(dados);
        row[20] = cpf;
        return row;
      }),
    ].map((valores, i) => ({ numero: i + 1, valores })),
  );
  const { linhas } = planejar(rows, base);
  expect(linhas.map((l) => l.celula)).toEqual([
    { campo: "CPF", valor: "123" },
    { campo: "CPF", valor: "Fórmula ou erro do Excel" },
  ]);
  expect(JSON.stringify(linhas)).not.toContain("IGNORAR");
});
it("ignora somente os dias de experiência antes de comparar linhas nos dois modelos", async () => {
  const outra = [...dados];
  outra[14] = "=A2";
  for (const planilha of [
    [cab, dados, outra],
    [original, expandir(dados), expandir(outra)],
  ]) {
    const rows = await csv(planilha);
    const plano = planejar(rows, base, true);
    expect(plano.linhas.map((l) => l.acao)).toEqual([
      "Admissão",
      "Sem alteração",
    ]);
    expect(plano.operacoes[0].vinculo.prazoExperienciaDias).toBeNull();
    expect(plano.operacoes[0].vinculo.prorrogacaoDias).toBe(45);
    expect(planejar(rows, base).linhas[1].acao).toBe("Erro");
  }
});
it("não associa códigos reaproveitados", async () => {
  const rows = await csv([cab, dados]);
  expect(
    planejar(rows, { ...base, ocupados: ["000342"] }).linhas[0].celula,
  ).toEqual({ campo: "Código", valor: "000342" });
});
it("preserva a grafia do código de cada linha repetida com erro", () => {
  const rows = selecionar(
    [cab, dados, [" 000342 ", ...dados.slice(1)]].map((valores, i) => ({
      numero: i + 1,
      valores,
    })),
  );
  const { linhas } = planejar(rows, { ...base, ocupados: ["000342"] });
  expect(linhas.map((l) => l.celula?.valor)).toEqual(["000342", " 000342 "]);
});
it("descarta Cargo atual nos dois modelos antes de comparar admissões", async () => {
  const outro = [...dados];
  outro[19] = "=A2";
  const rows = await csv([cab, dados, outro]);
  expect(rows[0].valores).not.toContain("Supervisora");
  expect(await csv([original, expandir(outro), expandir(dados)])).toEqual(rows);
  expect(planejar(rows, base).linhas.map((l) => l.acao)).toEqual([
    "Admissão",
    "Sem alteração",
  ]);
});
it("rejeita duas versões da mesma admissão e a readmissão que depende delas", async () => {
  const anterior = [...dados];
  anterior[0] = "000001";
  anterior[12] = "01/02/2020";
  anterior[13] = "01/02/2021";
  const conflito = [...anterior];
  conflito[1] = "Outro nome";
  const rows = await csv([cab, dados, anterior, conflito]);
  expect(planejar(rows, base).linhas.map((l) => l.acao)).toEqual([
    "Erro",
    "Erro",
    "Erro",
  ]);
});
it("reconhece dados pela coluna e não pela posição e rejeita fórmulas", async () => {
  const original = await csv([cab, dados]);
  expect(await csv([[...cab].reverse(), [...dados].reverse()])).toEqual(
    original,
  );
  const formula = [...dados];
  formula[1] = "=A2";
  expect(
    planejar(await csv([cab, formula]), base).linhas[0].mensagem,
  ).toContain("Nome");
});

it("descarta colunas extras antes da validação e aceita os dois layouts", async () => {
  const reduzido = await csv([cab, dados]);
  const completo = await csv([original, expandir(dados)]);
  expect(completo).toEqual(reduzido);
  expect(JSON.stringify(completo)).not.toContain("IGNORAR");
  expect(planejar(completo, base).linhas[0].acao).toBe("Admissão");
  const excel = await lerArquivo(
    "exemplo.xlsx",
    readFileSync(pasta + "exemplo-readmissao.xlsx"),
  );
  expect(excel[0]).toEqual(reduzido[0]);
  expect(
    selecionar([
      { numero: 1, valores: original },
      { numero: 2, valores: expandir(dados) },
    ]),
  ).toEqual(reduzido);
});
it("rejeita modelos vazios, cabeçalhos duplicados e arquivos ilegíveis", async () => {
  await expect(
    lerArquivo("base.xlsx", readFileSync(pasta + "funcionarios.xlsx")),
  ).rejects.toThrow(/dados/);
  await expect(
    csv([cab.map((c) => (c === "Sexo" ? "CPF" : c)), dados]),
  ).rejects.toThrow(/cabeçalho/i);
  await expect(lerArquivo("base.xlsx", Buffer.from("erro"))).rejects.toThrow();
});
it("ordena readmissões e preserva os números das linhas e as repetições", async () => {
  const anterior = [...dados];
  anterior[0] = "000010";
  anterior[12] = "01/02/2020";
  anterior[13] = "01/02/2021";
  const rows = await csv([cab, dados, anterior, dados]);
  expect(planejar(rows, base).linhas.map((l) => l.acao)).toEqual([
    "Readmissão",
    "Admissão",
    "Sem alteração",
  ]);
  anterior[13] = "";
  expect(planejar(await csv([cab, anterior, dados]), base).linhas[1].acao).toBe(
    "Erro",
  );
});
it.each([
  [8, "123"],
  [10, ""],
  [11, "31/02/1990"],
  [14, "366"],
  [18, "11111111111"],
] as const)("indica a coluna inválida %i", async (i, v) => {
  const row = [...dados];
  row[i] = v;
  const [linha] = planejar(await csv([cab, row]), base).linhas;
  expect(linha.acao).toBe("Erro");
  expect(linha.mensagem).toContain(cab[i]);
  expect(linha.celula).toEqual({ campo: cab[i], valor: v });
});
