import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { getAdminDiagnosticCode } from "../logging";
import type { EntregaRepository } from "./entregas.repository";

export type ResultadoSMTP = "ACEITA" | "TEMPORARIA" | "DEFINITIVA" | "INCERTA";
export type MensagemEntrega = {
  id: string;
  execucaoId: string;
  email: string;
  titulo: string;
  conteudo: string;
  cadastroUsuarioId?: string;
};
export interface TransporteEmail {
  preparar?(): Promise<{
    enviar: (mensagem: MensagemEntrega) => Promise<ResultadoSMTP>;
    smtpRevisao: number | null;
  }>;
  enviar(mensagem: MensagemEntrega): Promise<ResultadoSMTP>;
}
export const contadoresVazios = () => ({
  processadas: 0,
  enviadas: 0,
  falhas: 0,
  reagendadas: 0,
  incertas: 0,
  recuperadas: 0,
  ocupadas: 0,
});

export class EntregaNotificacaoService {
  constructor(
    private readonly repository: EntregaRepository,
    private readonly transporte: TransporteEmail,
    private readonly clock: () => number = () => performance.now(),
  ) {}

  async processarEvento(eventoId: string) {
    if (!z.uuid().safeParse(eventoId).success)
      throw new Error("Evento inválido.");
    return this.processar(eventoId.toLowerCase());
  }

  async processar(eventoId?: string) {
    const deadline = this.clock() + 20_000;
    const owner = randomUUID(),
      counters = contadoresVazios();
    let acquired = false;
    try {
      acquired = await this.repository.adquirir(owner);
      if (!acquired) return { ...counters, ocupadas: 1 };
      counters.recuperadas = await this.repository.recuperar(owner, 5);
      for (
        let i = counters.recuperadas;
        // Each transaction allows 0.5s acquisition + 1.5s execution.
        // Keep 10s for SMTP and 4s for conclusion/release, plus reserve/start.
        i < 5 && deadline - this.clock() >= 18_000;
        i++
      ) {
        const item = await this.repository.reservar(owner, eventoId);
        if (!item) break;
        const prepared = this.transporte.preparar
          ? await this.transporte.preparar()
          : null;
        // No SMTP until the attempt has committed. A crash from this point is uncertain.
        if (deadline - this.clock() < 16_000) break;
        const inicio = await this.repository.iniciar(
          item.id,
          item.execucaoId,
          owner,
          prepared?.smtpRevisao,
        );
        if (!inicio) break;
        if (deadline - this.clock() < 14_000) break;
        const outcome =
          inicio === "BLOQUEADA"
            ? "DEFINITIVA"
            : await (prepared
                ? prepared.enviar(item)
                : this.transporte.enviar(item));
        const state = await this.repository.concluir(
          item.id,
          item.execucaoId,
          owner,
          outcome,
        );
        if (!state) throw new Error("Reserva expirada.");
        counters.processadas++;
        if (state === "ENVIADA") counters.enviadas++;
        if (state === "PENDENTE") counters.reagendadas++;
        if (state === "FALHA") counters.falhas++;
        if (state === "FALHA" && outcome === "INCERTA") counters.incertas++;
      }
      return counters;
    } catch (error) {
      // Never retry here: SMTP may have accepted while the database failed.
      throw Object.assign(
        new Error("Processamento de notificações indisponível."),
        {
          code: getAdminDiagnosticCode(error),
        },
      );
    } finally {
      if (acquired) {
        try {
          await this.repository.liberar(owner);
        } catch {
          /* Lease expires safely. */
        }
      }
    }
  }
}
