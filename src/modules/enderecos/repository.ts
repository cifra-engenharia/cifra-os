import "server-only";
import { attributedAudit } from "@/core/audit/audit-attribution.server";
import type { PrismaClient, Prisma } from "@/generated/prisma/client";
import { autorizarEscritaPortal as autorizarEscritaGTI } from "../gti/portal-write-authorization";
import {
  type Comando,
  permissoes,
  publicar,
  ErroEndereco,
  transicao,
} from "./service";

const postal = {
  id: true,
  nome: true,
  logradouro: true,
  numero: true,
  bairro: true,
  cep: true,
  complemento: true,
  cidade: true,
  uf: true,
  mapa: true,
} as const;
const cliente = { id: true, nome: true, ativo: true } as const;
const contrato = {
  id: true,
  codigo: true,
  contrato: true,
  nomeFantasia: true,
  ativo: true,
  cliente: { select: { nome: true } },
} as const;
function opcao(c: Prisma.ContratoGetPayload<{ select: typeof contrato }>) {
  return {
    id: c.id,
    nome:
      [c.codigo, c.contrato || c.nomeFantasia, c.cliente?.nome]
        .filter(Boolean)
        .join(" · ") || c.id,
    ativo: c.ativo,
  };
}
const interno = { ...postal, versao: true, situacao: true } as const;
const detalhe = {
  ...interno,
  clientes: { select: { clienteId: true } },
  contratos: { select: { contratoId: true } },
} as const;
type Registro = Prisma.EnderecoGetPayload<{ select: typeof detalhe }>;
function snapshot({ clientes, contratos, ...base }: Registro) {
  return {
    ...base,
    clientes: clientes.map((c) => c.clienteId).sort(),
    contratos: contratos.map((c) => c.contratoId).sort(),
  };
}
async function conferirVinculos(
  tx: Prisma.TransactionClient,
  anterior: Registro | null,
  clientes: string[],
  contratos: string[],
) {
  const novos = clientes.filter(
    (id) => !anterior?.clientes.some((c) => c.clienteId === id),
  );
  const outros = contratos.filter(
    (id) => !anterior?.contratos.some((c) => c.contratoId === id),
  );
  if (
    novos.length !==
      (await tx.cliente.count({ where: { id: { in: novos }, ativo: true } })) ||
    outros.length !==
      (await tx.contrato.count({ where: { id: { in: outros }, ativo: true } }))
  )
    throw new ErroEndereco("Escolha clientes e contratos ativos.");
}
export class EnderecoRepository {
  constructor(private db: PrismaClient) {}
  ativos() {
    return this.db.endereco.findMany({
      select: postal,
      where: { situacao: "ATIVO" },
      orderBy: [{ nome: "asc" }, { id: "asc" }],
    });
  }
  estados() {
    return this.db.estado.findMany({
      select: { nome: true, uf: true },
      orderBy: { nome: "asc" },
    });
  }
  listar() {
    return this.db.endereco.findMany({
      select: interno,
      orderBy: [{ nome: "asc" }, { id: "asc" }],
    });
  }
  async obter(id: string) {
    const d = await this.db.endereco.findUnique({
      where: { id },
      select: {
        ...interno,
        clientes: { select: { cliente: { select: cliente } } },
        contratos: { select: { contrato: { select: contrato } } },
      },
    });
    if (!d) return null;
    return {
      ...d,
      clientes: d.clientes.map((c) => c.cliente),
      contratos: d.contratos.map((c) => opcao(c.contrato)),
    };
  }
  async buscar(tipo: "clientes" | "contratos", q: string) {
    const filtro = { contains: q, mode: "insensitive" } as const;
    if (tipo === "clientes")
      return this.db.cliente.findMany({
        select: cliente,
        where: { ativo: true, nome: filtro },
        orderBy: { nome: "asc" },
        take: 30,
      });
    return (
      await this.db.contrato.findMany({
        select: contrato,
        where: {
          ativo: true,
          OR: [
            { codigo: filtro },
            { contrato: filtro },
            { nomeFantasia: filtro },
            { cliente: { nome: filtro } },
          ],
        },
        orderBy: { codigo: "asc" },
        take: 30,
      })
    ).map(opcao);
  }
  async historico(id: string) {
    const eventos = await this.db.auditoria.findMany({
      where: { modulo: "GTI", entidade: "ENDERECO", entidadeId: id },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        createdAt: true,
        acao: true,
        camposAlterados: true,
        usuarioIncorporadoEmail: true,
        usuario: { select: { email: true } },
      },
    });
    return eventos.map((e) => ({
      id: e.id,
      data: e.createdAt.toISOString(),
      autor: e.usuario?.email ?? "Sistema",
      incorporado: e.usuarioIncorporadoEmail,
      acao: e.acao,
      campos: Array.isArray(e.camposAlterados)
        ? e.camposAlterados.join(", ")
        : "",
    }));
  }
  gravar(cmd: Comando, executor: string, requestId: string) {
    return this.db
      .$transaction(
        async (tx) => {
          await autorizarEscritaGTI(tx, executor, permissoes(cmd.acao));
          const ref = cmd.acao === "salvar" ? cmd.ref : cmd;
          const anterior = ref
            ? await tx.endereco.findUnique({
                where: { id: ref.id },
                select: detalhe,
              })
            : null;
          const conflito = () =>
            new ErroEndereco(
              "Outro usuário alterou o cadastro. Recarregue a página para revisar.",
              409,
            );
          if (ref && anterior?.versao !== ref.versao) throw conflito();
          if (cmd.acao === "excluir") {
            if (!anterior) throw conflito();
            const { id, versao } = cmd;
            await tx.enderecoCliente.deleteMany({ where: { enderecoId: id } });
            await tx.enderecoContrato.deleteMany({ where: { enderecoId: id } });
            await tx.endereco.delete({ where: { id, versao } });
            await tx.auditoria.create({
              data: await attributedAudit({
                modulo: "GTI",
                entidade: "ENDERECO",
                entidadeId: id,
                acao: "EXCLUIR",
                usuarioId: executor,
                requestId,
                versaoEntidade: versao + 1,
                resumo: "Endereço excluído",
                dadosAnteriores: snapshot(anterior),
              }),
            });
            return { id, versao: versao + 1 };
          }
          let registro: Registro;
          if (cmd.acao === "salvar") {
            const { clientes, contratos, uf, ...campos } = cmd.dados;
            if (anterior?.situacao === "ATIVO") publicar(cmd.dados);
            if (uf && !(await tx.estado.findUnique({ where: { uf } })))
              throw new ErroEndereco("Estado inválido.");
            await conferirVinculos(tx, anterior, clientes, contratos);
            const data = {
              ...campos,
              uf: uf || null,
              clientes: {
                create: clientes.map((clienteId) => ({ clienteId })),
              },
              contratos: {
                create: contratos.map((contratoId) => ({ contratoId })),
              },
            };
            registro = ref
              ? await tx.endereco.update({
                  where: ref,
                  data: {
                    ...data,
                    versao: { increment: 1 },
                    clientes: { deleteMany: {}, ...data.clientes },
                    contratos: { deleteMany: {}, ...data.contratos },
                  },
                  select: detalhe,
                })
              : await tx.endereco.create({ data, select: detalhe });
          } else {
            if (!anterior) throw conflito();
            const situacao = transicao(anterior.situacao, cmd.acao);
            if (situacao === "ATIVO") publicar(anterior);
            registro = await tx.endereco.update({
              where: { id: cmd.id, versao: cmd.versao },
              data: { situacao, versao: { increment: 1 } },
              select: detalhe,
            });
          }
          const antes = anterior ? snapshot(anterior) : undefined,
            depois = snapshot(registro);
          const acao =
            cmd.acao === "salvar"
              ? anterior
                ? "EDITAR"
                : "CRIAR"
              : cmd.acao === "inativar"
                ? "INATIVAR"
                : anterior?.situacao === "INATIVO"
                  ? "REATIVAR"
                  : "ATIVAR";
          const camposAlterados = (
            Object.keys(depois) as (keyof typeof depois)[]
          ).filter(
            (k) =>
              k !== "id" &&
              k !== "versao" &&
              JSON.stringify(antes?.[k]) !== JSON.stringify(depois[k]),
          );
          await tx.auditoria.create({
            data: await attributedAudit({
              modulo: "GTI",
              entidade: "ENDERECO",
              entidadeId: registro.id,
              acao,
              usuarioId: executor,
              requestId,
              versaoEntidade: registro.versao,
              dadosAnteriores: antes,
              dadosNovos: depois,
              camposAlterados,
            }),
          });
          return {
            id: registro.id,
            versao: registro.versao,
            situacao: registro.situacao,
          };
        },
        { timeout: 15000 },
      )
      .catch((error) => {
        if (error?.code === "P2025")
          throw new ErroEndereco(
            "Cadastro alterado. Recarregue a página.",
            409,
          );
        throw error;
      });
  }
}
