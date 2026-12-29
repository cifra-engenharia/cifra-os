import "server-only";
import { randomUUID } from "node:crypto";
import type { PrismaEventoNotificacaoTransaction } from "./eventos.repository";
import { z } from "zod";
import { EVENTOS_NOTIFICACAO } from "./eventos.catalog";
import type {
  EventoNotificacaoRepository,
  EventoNotificacaoTransaction,
  DestinatarioEventoInput,
} from "./eventos.repository";

const inputSchema = z.strictObject({
  eventoId: z.uuid().transform((value) => value.toLowerCase()),
  tipo: z.enum(["ADMIN_RECUPERADO", "VINCULO_ENCERRADO_USUARIO_ATIVO"]),
  alvoId: z.uuid().transform((value) => value.toLowerCase()),
  ocorridoEm: z.date(),
});
const contextSchema = z.strictObject({
  actorId: z.uuid().nullable(),
  requestId: z.uuid(),
});
export type EventoNotificacaoInput = z.output<typeof inputSchema>;
export type EventoContext = z.output<typeof contextSchema>;

// Only called inside the transaction that creates the confirmed local account.
export async function notificarCadastroConfirmado(
  tx: Pick<
    PrismaEventoNotificacaoTransaction,
    | "buscarCadastro"
    | "listarGestores"
    | "criarAviso"
    | "create"
    | "audit"
    | "criarEntregas"
  >,
  alvoId: string,
  requestId: string,
  ocorridoEm: Date,
) {
  const policy = EVENTOS_NOTIFICACAO.CADASTRO_CONFIRMADO;
  const usuario = await tx.buscarCadastro(alvoId);
  const nome =
    usuario.nome ?? usuario.funcionario?.nome ?? "Nome não informado";
  const conteudo = policy.conteudo(
    nome.replace(/\s+/g, " ").trim(),
    usuario.email,
  );
  const context = { actorId: null, requestId };
  const gestores = await tx.listarGestores();
  const recipients: DestinatarioEventoInput[] = [];
  let emails = 0;
  for (const { id, email } of gestores) {
    const aviso = await tx.criarAviso(
      {
        destinatarioId: id,
        titulo: policy.titulo,
        conteudo,
        criticidade: policy.criticidade,
      },
      context,
    );
    recipients.push({
      canal: "ERP",
      usuarioId: id,
      email: null,
      notificacaoId: aviso.id,
    });
    if (z.email().safeParse(email).success) {
      recipients.push({
        canal: "EMAIL",
        usuarioId: id,
        email,
        notificacaoId: null,
      });
      emails++;
    }
  }
  const saved = await tx.create(
    {
      id: randomUUID(),
      tipo: "CADASTRO_CONFIRMADO",
      alvoId,
      ocorridoEm,
      ...context,
      politicaVersao: policy.versao,
      obrigatorio: policy.obrigatorio,
      pendenciaEmFalha: policy.pendenciaEmFalha,
      situacaoConfiguracao: !emails
        ? "SEM_DESTINATARIOS_EMAIL"
        : emails === gestores.length
          ? "COMPLETA"
          : "EMAIL_PARCIAL",
      titulo: policy.titulo,
      conteudo,
      pendenciaId: null,
    },
    recipients,
  );
  await tx.audit(saved, context);
  await tx.criarEntregas(saved);
  return emails ? saved.id : null;
}
export class EventoNotificacaoError extends Error {
  constructor(
    readonly code:
      | "EVENTO_ENTRADA_INVALIDA"
      | "EVENTO_CONFLITANTE"
      | "EVENTO_ADMIN_INDISPONIVEL"
      | "EVENTO_ALVO_INVALIDO"
      | "EVENTO_CONFIGURACAO_INVALIDA",
  ) {
    super("Não foi possível registrar o evento de notificação.");
    this.name = "EventoNotificacaoError";
  }
}

export class EventoNotificacaoService {
  constructor(private readonly repository: EventoNotificacaoRepository) {}

  /** Internal server-only contract. The source producer authorizes its operation
   * and supplies a stable event UUID and trusted actor/correlation. */
  async registrar(
    raw: unknown,
    rawContext: EventoContext,
    transaction?: EventoNotificacaoTransaction,
  ) {
    const parsed = inputSchema.safeParse(raw),
      context = contextSchema.safeParse(rawContext);
    if (!parsed.success || !context.success)
      throw new EventoNotificacaoError("EVENTO_ENTRADA_INVALIDA");
    const input = parsed.data;
    const operation = async (tx: EventoNotificacaoTransaction) => {
      await tx.acquireLock(input.eventoId);
      const previous = await tx.findById(input.eventoId);
      if (previous) {
        if (previous.tipo !== input.tipo || previous.alvoId !== input.alvoId)
          throw new EventoNotificacaoError("EVENTO_CONFLITANTE");
        return previous;
      }
      const policy = EVENTOS_NOTIFICACAO[input.tipo];
      const admin = await tx.findAdmin(
        input.tipo === "ADMIN_RECUPERADO" ? input.alvoId : undefined,
      );
      if (!admin) throw new EventoNotificacaoError("EVENTO_ADMIN_INDISPONIVEL");
      if (
        input.tipo === "VINCULO_ENCERRADO_USUARIO_ATIVO" &&
        !(await tx.isActiveUser(input.alvoId))
      )
        throw new EventoNotificacaoError("EVENTO_ALVO_INVALIDO");
      const emails =
        input.tipo === "ADMIN_RECUPERADO"
          ? [admin.email]
          : await tx.readRhEmails();
      if (emails.some((email) => !z.email().safeParse(email).success))
        throw new EventoNotificacaoError("EVENTO_CONFIGURACAO_INVALIDA");
      const aviso = await tx.criarAviso(
        {
          destinatarioId: admin.id,
          titulo: policy.titulo,
          conteudo: policy.conteudo,
          criticidade: policy.criticidade,
        },
        context.data,
      );
      const recipients: DestinatarioEventoInput[] = [
        {
          canal: "ERP",
          usuarioId: admin.id,
          email: null,
          notificacaoId: aviso.id,
        },
        ...emails.map((email) => ({
          canal: "EMAIL" as const,
          usuarioId: input.tipo === "ADMIN_RECUPERADO" ? admin.id : null,
          email,
          notificacaoId: null,
        })),
      ];
      const pendenciaId =
        input.tipo === "VINCULO_ENCERRADO_USUARIO_ATIVO"
          ? (
              await tx.criarPendencia(
                input,
                admin.id,
                policy.conteudo,
                context.data,
              )
            ).id
          : null;
      const saved = await tx.create(
        {
          id: input.eventoId,
          tipo: input.tipo,
          alvoId: input.alvoId,
          ocorridoEm: input.ocorridoEm,
          actorId: context.data.actorId,
          requestId: context.data.requestId,
          politicaVersao: policy.versao,
          obrigatorio: policy.obrigatorio,
          pendenciaEmFalha: policy.pendenciaEmFalha,
          situacaoConfiguracao: emails.length
            ? "COMPLETA"
            : "SEM_DESTINATARIOS_EMAIL",
          titulo: policy.titulo,
          conteudo: policy.conteudo,
          pendenciaId,
        },
        recipients,
      );
      await tx.audit(saved, context.data);
      await tx.criarEntregas(saved);
      return saved;
    };
    return transaction
      ? operation(transaction)
      : this.repository.withTransaction(operation);
  }

  /** Delivery/retry reads only the frozen record, never current preferences or email. */
  async consultarParaEntrega(id: string) {
    const parsed = z.uuid().safeParse(id);
    if (!parsed.success)
      throw new EventoNotificacaoError("EVENTO_ENTRADA_INVALIDA");
    return this.repository.findById(parsed.data.toLowerCase());
  }
}
