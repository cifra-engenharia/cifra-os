import "server-only";
import { attributedAudit } from "@/core/audit/audit-attribution.server";

import { z } from "zod";

import { ufsLotacao } from "@/core/lotacao/estados";
import { Prisma } from "@/generated/prisma/client";

const uuid = z.uuid();
const statusUsuario = z.enum(["ATIVO", "INATIVO", "AGUARDANDO_ACESSO"]);
const tipoUsuario = z.enum(["ADMIN", "REGULAR"]);
const statusCredential = z.enum(["ATIVA", "USADA", "EXPIRADA", "INVALIDADA"]);

// Only explicitly reviewed business fields may reach persistence. Never pass
// provider responses, credentials, request bodies or complete database records.
const snapshots = {
  REENVIO_NOTIFICACAO: z.object({
    entregaId: uuid,
    destinatario: z.email(),
    canal: z.literal("EMAIL"),
    numero: z.number().int().min(2),
    aceitaRisco: z.boolean(),
    conferenciaRegistrada: z.boolean(),
    resultado: z.enum([
      "AGENDADA",
      "ACEITA",
      "TEMPORARIA",
      "DEFINITIVA",
      "ESGOTADA",
      "INCERTA",
      "INTERROMPIDA",
    ]),
  }),
  RECONCILIACAO: z.object({
    origem: z.enum(["EMAIL", "SUBSTITUICAO"]),
    operacaoId: uuid,
    acao: z.enum(["RESTAURAR_EMAIL", "CONCLUIR_EMAIL", "RETOMAR_SUBSTITUICAO"]),
    etapa: z.enum(["CONSULTA", "EMAIL", "CRIACAO", "EXCLUSAO"]),
    resultado: z
      .enum(["CONCLUIDA", "INVESTIGAR", "FALHA", "INCERTA"])
      .nullable(),
  }),
  SUBSTITUICAO_ADMIN: z.object({
    adminOrigemId: uuid,
    email: z.email(),
    status: z.enum([
      "PREPARADA",
      "PRONTA",
      "CONFIRMANDO",
      "CANCELANDO",
      "EXPIRANDO",
      "CONCLUIDA",
      "CANCELADA",
      "EXPIRADA",
    ]),
    geracao: z.number().int().nonnegative(),
    tentativasFalhas: z.number().int().nonnegative(),
    expiraEm: z.iso.datetime(),
    sucessorId: uuid.nullable(),
    inconsistente: z.boolean(),
  }),
  ENTREGA_NOTIFICACAO: z.object({
    status: z.enum([
      "PENDENTE",
      "PROCESSANDO",
      "ENVIADA",
      "FALHA",
      "CANCELADA",
    ]),
    resultado: z.enum([
      "ACEITA",
      "TEMPORARIA",
      "DEFINITIVA",
      "ESGOTADA",
      "INCERTA",
      "INTERROMPIDA",
    ]),
    tentativas: z.number().int().min(1),
    pendenciaId: uuid.nullable(),
  }),
  EVENTO_NOTIFICACAO: z.object({
    tipo: z.enum([
      "ADMIN_RECUPERADO",
      "VINCULO_ENCERRADO_USUARIO_ATIVO",
      "CADASTRO_CONFIRMADO",
    ]),
    usuarioId: uuid,
    politicaVersao: z.number().int().positive(),
    situacaoConfiguracao: z.enum([
      "COMPLETA",
      "SEM_DESTINATARIOS_EMAIL",
      "EMAIL_PARCIAL",
    ]),
    pendenciaId: uuid.nullable(),
  }),
  USUARIO: z.object({
    funcionarioId: uuid.nullable().optional(),
    perfilId: uuid.nullable().optional(),
    perfilIds: z.array(uuid).optional(),
    email: z.email().optional(),
    status: statusUsuario.optional(),
    uf_lotacao: z.enum(ufsLotacao).optional(),
    motivo: z.string().max(500).nullable().optional(),
    sessoesEncerradas: z.boolean().optional(),
    tipoUsuario: tipoUsuario.optional(),
    tipo_usuario: tipoUsuario.optional(),
    trocaSenhaObrigatoria: z.boolean().optional(),
    operacaoEmailId: uuid.optional(),
    resultadoAlteracaoEmail: z
      .enum(["CONCLUIDA", "FALHA_AUTH", "COMPENSADA", "INCONSISTENTE"])
      .optional(),
    bloqueioTecnicoEmail: z.boolean().optional(),
    telefoneFuncionalDefinido: z.boolean().optional(),
    nomeDefinido: z.boolean().optional(),
    fotoDefinida: z.boolean().optional(),
    estadoTroca: z
      .enum(["ENVIANDO", "INCERTA", "RECUSADA", "CONCLUIDA", "SUPERADA"])
      .optional(),
    senhaAlterada: z.boolean().optional(),
  }),
  PERFIL: z.object({
    nome: z.string().max(100).optional(),
    descricao: z.string().max(500).nullable().optional(),
    ativo: z.boolean().optional(),
    permissaoIds: z.array(uuid).optional(),
  }),
  PERMISSAO: z.object({
    perfilId: uuid.optional(),
    permissaoIds: z.array(uuid).optional(),
  }),
  REDEFINICAO_SENHA: z.object({
    motivo: z.string().max(500).optional(),
    expiraEm: z.iso.datetime().optional(),
    usuarioAlvoId: uuid.optional(),
    ocorridoEm: z.iso.datetime().optional(),
    status: statusCredential.optional(),
    tentativasFalhas: z.number().int().min(0).max(5).optional(),
  }),
  ADMIN: z.object({
    usuarioId: uuid.optional(),
    tipoUsuario: tipoUsuario.optional(),
    status: statusUsuario.optional(),
  }),
  CONFIGURACAO: z.object({
    valor: z.union([z.string(), z.number().finite(), z.boolean()]).optional(),
  }),
  SECRET: z.object({}),
  NOTIFICACAO: z.object({
    usuarioId: uuid.optional(),
    status: z.enum(["NOVA", "LIDA", "ARQUIVADA"]).optional(),
    criticidade: z.enum(["NORMAL", "ALTA"]).optional(),
    lidaEm: z.iso.datetime().nullable().optional(),
    arquivadaEm: z.iso.datetime().nullable().optional(),
    enviada: z.boolean().optional(),
    tentativas: z.number().int().nonnegative().optional(),
  }),
  PENDENCIA_ADMINISTRATIVA: z.object({
    usuarioId: uuid.optional(),
    resolvida: z.boolean().optional(),
    status: z
      .enum(["ABERTA", "EM_ANALISE", "RESOLVIDA", "CANCELADA"])
      .optional(),
    prioridade: z.enum(["BAIXA", "MEDIA", "ALTA", "CRITICA"]).optional(),
    responsavelId: uuid.nullable().optional(),
    anteriorId: uuid.nullable().optional(),
    primeiraOcorrenciaEm: z.iso.datetime().nullable().optional(),
    ultimaOcorrenciaEm: z.iso.datetime().nullable().optional(),
    contadorRecorrencia: z.number().int().nonnegative().optional(),
  }),
};

const entities = {
  REENVIO_NOTIFICACAO: "Reenvio de notificação",
  RECONCILIACAO: "Reconciliação de Auth e banco",
  SUBSTITUICAO_ADMIN: "Substituição do Admin",
  ENTREGA_NOTIFICACAO: "Entrega de notificação",
  EVENTO_NOTIFICACAO: "Evento de notificação",
  USUARIO: "Usuário",
  PERFIL: "Perfil",
  PERMISSAO: "Permissão",
  REDEFINICAO_SENHA: "Redefinição de senha",
  ADMIN: "Admin",
  CONFIGURACAO: "Configuração",
  SECRET: "Secret",
  NOTIFICACAO: "Notificação",
  PENDENCIA_ADMINISTRATIVA: "Pendência administrativa",
} as const;

const actions = {
  CRIACAO: "criação",
  CRIACAO_MANUAL: "criação manual",
  ATUALIZACAO: "atualização",
  ALTERACAO_STATUS: "alteração de status",
  ALTERACAO_EMAIL: "alteração de e-mail",
  ATRIBUICAO_PERFIL: "atribuição de perfil",
  REMOCAO_PERFIL: "remoção de perfil",
  ALTERACAO_PERMISSOES: "alteração de permissões",
  INATIVACAO: "inativação",
  REATIVACAO: "reativação",
  EMISSAO: "emissão",
  INVALIDACAO: "invalidação",
  EXPIRACAO: "expiração",
  TENTATIVA_FALHA: "tentativa falha",
  USO: "uso",
  TROCA_SENHA_OBRIGATORIA: "troca obrigatória de senha",
  TENTATIVA_TROCA_PERFIL: "acompanhamento de troca de senha",
  ALTERACAO_SENHA: "alteração de senha",
  SUBSTITUICAO_ADMIN: "substituição do Admin",
  ENVIO: "envio",
  REENVIO: "reenvio",
  FALHA: "falha",
  RESOLUCAO: "resolução",
  REABERTURA: "reabertura",
  COMENTARIO: "comentário",
  ATRIBUICAO: "atribuição",
} as const;

export type AdminAuditInput = {
  entity: keyof typeof entities;
  entityId: string;
  action: keyof typeof actions;
  actorId: string | null;
  requestId: string;
  before?: unknown;
  after?: unknown;
  changedFields?: unknown;
  version?: number;
  at?: Date;
  severity?: "NORMAL" | "ALTA";
};

/** Read-side projection: tolerate partial legacy snapshots, never unknown fields. */
export function sanitizeAdminAuditRead(
  entity: string,
  value: unknown,
): Prisma.InputJsonValue | null {
  if (entity === "SECRET") return "[PROTEGIDO]";
  if (
    !Object.hasOwn(snapshots, entity) ||
    value === null ||
    typeof value !== "object" ||
    Array.isArray(value)
  )
    return null;
  const shape = snapshots[entity as keyof typeof snapshots].shape;
  const result: Record<string, Prisma.InputJsonValue | null> = {};
  for (const [key, validator] of Object.entries(shape)) {
    if (!Object.hasOwn(value, key)) continue;
    const parsed = validator.safeParse((value as Record<string, unknown>)[key]);
    if (parsed.success && parsed.data !== undefined)
      result[key] = parsed.data as Prisma.InputJsonValue | null;
  }
  return result;
}

export function adminAuditReadSummary(
  entity: string,
  action: string,
  original: string | null,
) {
  if (
    !original ||
    !Object.hasOwn(entities, entity) ||
    !Object.hasOwn(actions, action)
  )
    return null;
  return `${entities[entity as keyof typeof entities]}: ${actions[action as keyof typeof actions]}.`;
}

const contextSchema = z.object({
  entity: z.enum(
    Object.keys(entities) as [
      keyof typeof entities,
      ...Array<keyof typeof entities>,
    ],
  ),
  entityId: uuid,
  action: z.enum(
    Object.keys(actions) as [
      keyof typeof actions,
      ...Array<keyof typeof actions>,
    ],
  ),
  actorId: uuid.nullable(),
  requestId: uuid,
  version: z.number().int().positive().optional(),
  at: z.date().optional(),
  severity: z.enum(["NORMAL", "ALTA"]).default("NORMAL"),
});

/** Uses the caller's transaction; a persistence failure must propagate. */
export async function writeAdminAudit(
  transaction: Prisma.TransactionClient,
  input: AdminAuditInput,
): Promise<void> {
  let data: Prisma.AuditoriaUncheckedCreateInput;
  try {
    const context = contextSchema.parse(input);
    const schema = snapshots[context.entity];
    const protect = context.entity === "SECRET";
    const snapshot = (
      value: unknown,
    ): Prisma.InputJsonValue | typeof Prisma.DbNull =>
      protect
        ? "[PROTEGIDO]"
        : value == null
          ? Prisma.DbNull
          : schema.parse(value);
    const allowedFields = new Set(Object.keys(schema.shape));
    const changedFields = protect
      ? ["valor"]
      : z
          .array(z.string())
          .parse(input.changedFields ?? [])
          .filter((field) => allowedFields.has(field));
    data = {
      modulo: "ADMIN",
      entidade: context.entity,
      entidadeId: context.entityId,
      acao: context.action,
      usuarioId: context.actorId,
      requestId: context.requestId,
      resumo: `${entities[context.entity]}: ${actions[context.action]}.`,
      dadosAnteriores: snapshot(input.before),
      dadosNovos: snapshot(input.after),
      camposAlterados: [...new Set(changedFields)],
      versaoEntidade: context.version,
      createdAt: context.at,
      criticidade: context.severity,
    };
  } catch {
    // Zod errors may contain input values; expose only a controlled message.
    throw new Error("Evento de auditoria inválido.");
  }
  await transaction.auditoria.create({ data: await attributedAudit(data) });
}
