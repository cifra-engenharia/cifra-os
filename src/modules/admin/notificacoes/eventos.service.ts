import "server-only";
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
