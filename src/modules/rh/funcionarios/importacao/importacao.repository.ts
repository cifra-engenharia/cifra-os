import { randomUUID } from "node:crypto";
import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { currentAuditIncorporation } from "@/modules/auth/incorporacao/request-context.server";
import { attributedAudit } from "@/core/audit/audit-attribution.server";
import { normalizeDigits } from "../funcionarios.schemas";
import type { Base, Operacao } from "./planejar";
import type { Linha, Registro } from "./tipos";

type Tx = Prisma.TransactionClient;
export function transacao<T>(db: PrismaClient, fn: (tx: Tx) => Promise<T>) {
  return db.$transaction(fn, {
    isolationLevel: "Serializable",
    timeout: 60000,
  });
}
export async function consultar(
  tx: Tx,
  rows: Registro[],
  confirmar: boolean,
): Promise<Base> {
  const cpfs = [
    ...new Set(
      rows
        .map((r) => normalizeDigits(r.valores[18]))
        .filter((c) => c.length === 11),
    ),
  ];
  const codes = [
    ...new Set(
      rows
        .map((r) => r.valores[0].replace(/\s+/g, " ").normalize("NFKC"))
        .filter((c) => c.length <= 100),
    ),
  ];
  if (confirmar) {
    const keys = [
      ...cpfs.map((c) => "funcionario:cpf:" + c),
      ...codes.map((c) => "vinculo:codigo:" + c),
    ].sort();
    if (keys.length)
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(k,0))::text FROM unnest(ARRAY[${Prisma.join(keys)}]::text[]) AS t(k)`;
  }
  const pessoas = await tx.funcionario.findMany({
    where: { cpf: { in: cpfs } },
    orderBy: { id: "asc" },
    include: {
      vinculos: {
        orderBy: { id: "asc" },
        include: {
          movimentacoes: {
            orderBy: { inicioEm: "desc" },
            take: 1,
            select: {
              cargoId: true,
              contratoId: true,
              inicioEm: true,
              fimEm: true,
            },
          },
        },
      },
    },
  });
  const codigos = await tx.vinculoFuncionario.findMany({
    where: { codigo: { in: codes } },
    select: { codigo: true },
    orderBy: { codigo: "asc" },
  });
  return { pessoas, ocupados: codigos.map((c) => c.codigo) };
}
function preenchidos<T extends object>(data: T) {
  return Object.fromEntries(
    Object.entries(data).filter(([, v]) => v != null),
  ) as Partial<T>;
}
export async function gravar(
  tx: Tx,
  operacoes: Operacao[],
  linhas: Linha[],
  usuarioId: string,
  nomeArquivo: string,
  encerrados: Set<number>,
) {
  const lote = randomUUID();
  const agora = new Date();
  const incorporacao = await currentAuditIncorporation();
  const autor = await attributedAudit({ usuarioId });
  const auditorias: Prisma.AuditoriaCreateManyInput[] = [];
  const pessoas: Prisma.FuncionarioCreateManyInput[] = [];
  const vinculos: Prisma.VinculoFuncionarioCreateManyInput[] = [];
  const movimentos: Prisma.MovimentacaoFuncionarioCreateManyInput[] = [];
  const ids = new Map<string, string>();
  function auditar(
    entidade: string,
    entidadeId: string,
    acao: string,
    camposAlterados: string[],
    numero?: number,
  ) {
    auditorias.push({
      ...autor,
      modulo: "RH",
      entidade,
      entidadeId,
      acao,
      requestId: lote,
      camposAlterados,
      dadosNovos: { origem: "IMPORTACAO", lote, ...(numero ? { numero } : {}) },
    });
  }
  for (const op of operacoes) {
    const { pessoa, atual, anterior, linha, vinculo, fim } = op;
    const funcionarioId = atual?.id ?? ids.get(pessoa.cpf) ?? randomUUID();
    ids.set(pessoa.cpf, funcionarioId);
    if (op.alterarPessoa) {
      if (!atual) pessoas.push({ ...pessoa, id: funcionarioId });
      else
        await tx.funcionario.update({
          where: { id: funcionarioId, versao: atual.versao },
          data: { ...preenchidos(pessoa), versao: { increment: 1 } },
        });
      auditar(
        "FUNCIONARIO",
        funcionarioId,
        atual ? "ATUALIZACAO" : "CRIACAO",
        op.campos.filter((k) => k in pessoa),
        linha.numero,
      );
    }
    const vinculoId = anterior?.id ?? randomUUID();
    if (!anterior)
      vinculos.push({
        ...vinculo,
        id: vinculoId,
        funcionarioId,
        dataDesligamento: fim,
      });
    else if (op.alterarVinculo)
      await tx.vinculoFuncionario.update({
        where: { id: vinculoId, versao: anterior.versao },
        data: {
          ...preenchidos(vinculo),
          dataDesligamento: fim,
          versao: { increment: 1 },
        },
      });
    if (!anterior || op.alterarVinculo) {
      const acao = !anterior
        ? linha.acao === "Readmissão"
          ? "READMISSAO"
          : "ADMISSAO"
        : linha.acao === "Desligamento"
          ? "DESLIGAMENTO"
          : "ATUALIZACAO";
      auditar(
        "VINCULO_FUNCIONARIO",
        vinculoId,
        acao,
        op.campos.filter((k) => !(k in pessoa)),
        linha.numero,
      );
    }
    const anteriorMov = anterior?.movimentacoes[0];
    const inicioEm = new Date(
      Math.max(+agora, anteriorMov ? +anteriorMov.inicioEm + 1 : 0),
    );
    const fechamento = incorporacao
      ? {
          encerramentoExecutorEmail: incorporacao.operatorEmail,
          encerramentoUsuarioIncorporadoEmail: incorporacao.email,
        }
      : {};
    if (anteriorMov && !anteriorMov.fimEm && fim) {
      await tx.movimentacaoFuncionario.update({
        where: {
          vinculoId_inicioEm: { vinculoId, inicioEm: anteriorMov.inicioEm },
        },
        data: { fimEm: inicioEm, ...fechamento },
      });
    }
    if (!anterior) {
      movimentos.push({
        vinculoId,
        inicioEm,
        fimEm: fim ? inicioEm : null,
        origem: "IMPORTACAO",
        cargoId: null,
        contratoId: null,
        ...(incorporacao
          ? {
              executorEmail: incorporacao.operatorEmail,
              usuarioIncorporadoEmail: incorporacao.email,
            }
          : {}),
        ...(fim ? fechamento : {}),
      });
      auditar(
        "MOVIMENTACAO_FUNCIONARIO",
        vinculoId,
        "CRIACAO",
        ["inicioEm", "origem"],
        linha.numero,
      );
    }
  }
  if (pessoas.length) await tx.funcionario.createMany({ data: pessoas });
  if (vinculos.length)
    await tx.vinculoFuncionario.createMany({ data: vinculos });
  if (movimentos.length)
    await tx.movimentacaoFuncionario.createMany({ data: movimentos });
  await tx.importacaoFuncionario.create({
    data: {
      id: lote,
      usuarioId,
      nomeArquivo,
      status: "CONCLUIDA",
      totalLinhas: linhas.length,
      totalImportadas: operacoes.length,
      totalInvalidas: linhas.filter((l) => l.acao === "Erro").length,
      totalJaCadastradas: linhas.filter((l) => l.acao === "Sem alteração")
        .length,
      totalInativasEncontradas: operacoes.filter(
        (o) => o.anterior?.dataDesligamento,
      ).length,
    },
  });
  await tx.itemImportacaoFuncionario.createMany({
    data: linhas.map((l) => ({
      importacaoId: lote,
      numeroLinha: l.numero,
      resultado:
        l.acao === "Erro"
          ? "REJEITADO"
          : l.acao === "Sem alteração"
            ? encerrados.has(l.numero)
              ? "JA_CADASTRADO_INATIVO"
              : "JA_CADASTRADO_ATIVO"
            : "IMPORTADO",
      mensagem: [l.acao, l.mensagem].filter(Boolean).join(" — "),
    })),
  });
  auditar("IMPORTACAO_FUNCIONARIO", lote, "IMPORTAR", []);
  await tx.auditoria.createMany({ data: auditorias });
  return lote;
}
