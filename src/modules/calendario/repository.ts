import "server-only";
import { z } from "zod";
import { prisma } from "@/core/database/prisma";
import type { Prisma } from "@/generated/prisma/client";
import { attributedAudit } from "@/core/audit/audit-attribution.server";
import { autorizarEscritaPortal as verificar } from "@/modules/gti/portal-write-authorization";
import {
  Falha,
  codigo,
  eventoSchema,
  publico,
  permite,
  agoraBrasilia,
  type Pessoa,
} from "./service";
type Tx = Prisma.TransactionClient;
export async function pessoas(tx: Tx, id?: string): Promise<Pessoa[]> {
  const users = await tx.usuario.findMany({
    where: {
      id,
      status: "ATIVO",
      tipoUsuario: "REGULAR",
      bloqueioTecnicoEmail: false,
      funcionario: { vinculos: { some: { dataDesligamento: null } } },
    },
    select: {
      id: true,
      ufLotacao: true,
      funcionario: {
        select: {
          nome: true,
          vinculos: {
            where: { dataDesligamento: null },
            select: { setorId: true },
          },
        },
      },
    },
  });
  return users
    .map((u) => ({
      id: u.id,
      nome: u.funcionario!.nome,
      uf: u.ufLotacao,
      setorId: u.funcionario!.vinculos[0].setorId,
    }))
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
}
export function listarSetores() {
  return prisma.setor.findMany({
    include: {
      _count: { select: { vinculos: { where: { dataDesligamento: null } } } },
    },
    orderBy: { nome: "asc" },
  });
}
export async function salvarSetor(usuarioId: string, raw: unknown) {
  const { id, versao, ...data } = z
    .object({
      id: z.uuid().optional(),
      versao: z.number().int().positive().optional(),
      nome: z.string().trim().min(1).max(120),
      ativo: z.boolean(),
    })
    .parse(raw);
  if (id && !versao) throw new Falha("Informe a versão.");
  return prisma.$transaction(async (tx) => {
    await verificar(tx, usuarioId, [
      "rh.setores.visualizar",
      "rh.setores." + (id ? "editar" : "criar"),
    ]);
    const antes = id
      ? await tx.setor.findUnique({
          where: { id },
          select: { nome: true, ativo: true },
        })
      : null;
    const saved = id
      ? await tx.setor.update({
          where: { id, versao },
          data: { ...data, versao: { increment: 1 } },
        })
      : await tx.setor.create({ data });
    await tx.auditoria.create({
      data: await attributedAudit({
        usuarioId,
        modulo: "RH",
        entidade: "SETOR",
        entidadeId: saved.id,
        acao: id ? "ATUALIZACAO" : "CRIACAO",
        dadosAnteriores: antes ?? undefined,
        dadosNovos: data,
        versaoEntidade: saved.versao,
      }),
    });
    return { id: saved.id };
  });
}

export async function opcoesPublico(
  usuarioId: string,
  grants: string[],
  eventoId: string | null,
) {
  if (eventoId) {
    const evento = await prisma.eventoCalendario.findUnique({
      where: { id: z.uuid().parse(eventoId) },
      select: { autorId: true },
    });
    if (!evento || !permite(grants, "editar", evento.autorId === usuarioId))
      throw new Falha("Acesso negado.", 403);
  } else if (!permite(grants, "criar", true))
    throw new Falha("Acesso negado.", 403);
  const [usuarios, setores] = await Promise.all([
    pessoas(prisma),
    prisma.setor.findMany({
      where: { ativo: true },
      select: { id: true, nome: true },
      orderBy: { nome: "asc" },
    }),
  ]);
  return { usuarios, setores };
}
function audiencia(eu?: Pessoa): Prisma.EventoCalendarioWhereInput[] {
  return eu
    ? [
        { todos: true },
        { pessoas: { has: eu.id } },
        ...(eu.uf ? [{ ufs: { has: eu.uf } }] : []),
        ...(eu.setorId ? [{ setores: { has: eu.setorId } }] : []),
      ]
    : [];
}
// A última data é inclusiva somente para eventos de dia inteiro.
function vigente(limite: string): Prisma.EventoCalendarioWhereInput {
  return {
    OR: [
      { diaInteiro: true, fim: { gte: limite.slice(0, 10) } },
      { diaInteiro: false, fim: { gt: limite } },
    ],
  };
}
export async function proximos(usuarioId: string) {
  const [eu] = await pessoas(prisma, usuarioId);
  if (!eu) return { eventos: [], restantes: 0 };
  const where: Prisma.EventoCalendarioWhereInput = {
    cancelado: false,
    OR: audiencia(eu),
    AND: vigente(agoraBrasilia()),
  };
  const [eventos, total] = await prisma.$transaction(
    [
      prisma.eventoCalendario.findMany({
        where,
        select: {
          id: true,
          titulo: true,
          inicio: true,
          categoria: true,
          diaInteiro: true,
        },
        orderBy: [{ inicio: "asc" }, { id: "asc" }],
        take: 2,
      }),
      prisma.eventoCalendario.count({ where }),
    ],
    { isolationLevel: "RepeatableRead" },
  );
  return { eventos, restantes: total - eventos.length };
}
export async function consultar(
  usuarioId: string,
  grants: string[],
  incorporado: boolean,
  mes: string,
) {
  const gestao = (["editar", "cancelar"] as const).some((a) =>
    permite(grants, a, false),
  );
  const [eu] = await pessoas(prisma, usuarioId);
  const [prefs, registros] = await Promise.all([
    prisma.agendaUsuario.findUnique({
      where: { usuarioId },
      select: {
        aniversarios: true,
        conta: true,
        erro: true,
      },
    }),
    prisma.eventoCalendario.findMany({
      where: {
        inicio: { lt: mes + "-32" },
        AND: vigente(mes + "-01T00:00"),
        OR: gestao
          ? undefined
          : [
              ...(permite(grants, "editar", true) ||
              permite(grants, "cancelar", true)
                ? [{ autorId: usuarioId }]
                : []),
              ...audiencia(eu),
            ],
      },
      include: {
        autor: { select: { nome: true } },
        copias: {
          where: { usuarioId },
          select: { selecionado: true, versao: true },
        },
      },
      orderBy: { inicio: "asc" },
    }),
  ]);
  const eventos = registros.flatMap(({ autor, autorId, copias, ...e }) => {
    const proprio = autorId === usuarioId,
      destinado = !!eu && publico(e, eu);
    const editor = permite(grants, "editar", proprio);
    if (e.cancelado && !editor && !permite(grants, "cancelar", proprio))
      return [];
    return [
      {
        ...e,
        ...(!editor ? { ufs: [], pessoas: [], setores: [] } : {}),
        autor: autor.nome || "CIFRA",
        proprio,
        destinado,
        selecionado: !!copias[0]?.selecionado,
        sincronizado: copias[0]?.versao === e.versao,
      },
    ];
  });
  return {
    eventos,
    grants: grants.filter((g) => g === "*" || g.startsWith("calendario.")),
    aniversarios: prefs?.aniversarios ?? true,
    google:
      incorporado || !eu
        ? null
        : { conta: prefs?.conta ?? null, erro: prefs?.erro ?? null },
  };
}
const revisao = z.object({ id: z.uuid(), versao: z.number().int().positive() });
export async function publicar(usuarioId: string, raw: unknown) {
  const { acao } = z
    .object({ acao: z.enum(["criar", "editar", "cancelar"]) })
    .parse(raw);
  const ref = acao === "criar" ? null : revisao.parse(raw);
  return prisma.$transaction(async (tx) => {
    const anterior = ref
      ? await tx.eventoCalendario.findUnique({ where: { id: ref.id } })
      : null;
    if (ref && !anterior) throw new Falha("Evento indisponível.", 404);
    await verificar(tx, usuarioId, [
      codigo(acao, anterior?.autorId === usuarioId),
    ]);
    if (anterior?.cancelado || (anterior && anterior.versao !== ref?.versao))
      throw new Falha("O evento mudou. Atualize a página.", 409);
    const publicoAtual = await pessoas(tx);
    const entrada = acao === "cancelar" ? null : eventoSchema.parse(raw);
    const { avisar, ...alteracoes } = entrada ?? { avisar: true };
    if (entrada) {
      if (entrada.todos)
        Object.assign(alteracoes, { ufs: [], setores: [], pessoas: [] });
      else {
        const setores = await tx.setor.findMany({
          where: { ativo: true, id: { in: entrada.setores } },
          select: { id: true },
        });
        if (
          entrada.setores.some(
            (id) =>
              !setores.some((s) => s.id === id) &&
              !anterior?.setores.includes(id),
          ) ||
          entrada.pessoas.some(
            (id) =>
              !publicoAtual.some((p) => p.id === id) &&
              !anterior?.pessoas.includes(id),
          )
        )
          throw new Falha("Revise os destinatários.");
      }
    }
    const evento = ref
      ? await tx.eventoCalendario.update({
          where: ref,
          data: {
            ...alteracoes,
            cancelado: !entrada,
            versao: { increment: 1 },
          },
        })
      : await tx.eventoCalendario.create({
          data: {
            ...(alteracoes as Omit<import("./service").Formulario, "avisar">),
            autorId: usuarioId,
          },
        });
    const mudancas = (Object.keys(evento) as (keyof typeof evento)[]).filter(
      (k) =>
        k !== "versao" &&
        JSON.stringify(anterior?.[k]) !== JSON.stringify(evento[k]),
    );
    await tx.auditoria.create({
      data: await attributedAudit({
        usuarioId,
        modulo: "CALENDARIO",
        entidade: "EVENTO",
        entidadeId: evento.id,
        acao: acao.toUpperCase(),
        camposAlterados: mudancas,
        versaoEntidade: evento.versao,
        dadosNovos: {
          cancelado: evento.cancelado,
          detalhes: evento.detalhes,
          avisar,
        },
      }),
    });
    if (
      !anterior
        ? avisar
        : evento.cancelado ||
          mudancas.some((k) =>
            ["inicio", "fim", "diaInteiro", "local", "link"].includes(k),
          )
    ) {
      const titulo = evento.cancelado
        ? "Evento cancelado"
        : anterior
          ? "Evento alterado"
          : "Novo evento";
      const data = publicoAtual
        .filter((p) => publico(evento, p))
        .map((p) => ({
          destinatarioId: p.id,
          titulo,
          conteudo:
            (evento.todos ? evento.titulo : "Evento interno") +
            " · " +
            evento.inicio.slice(0, 10).split("-").reverse().join("/") +
            (evento.diaInteiro ? "" : " às " + evento.inicio.slice(11)) +
            ". Consulte o calendário.",
        }));
      if (data.length) await tx.notificacao.createMany({ data });
    }
    return { id: evento.id };
  });
}
