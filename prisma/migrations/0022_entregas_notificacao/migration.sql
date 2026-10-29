-- Additive outbox. Existing events are deliberately not backfilled.
CREATE TYPE "StatusEntregaNotificacao" AS ENUM ('PENDENTE', 'PROCESSANDO', 'ENVIADA', 'FALHA', 'CANCELADA');
CREATE TYPE "ResultadoEntregaNotificacao" AS ENUM ('ACEITA', 'TEMPORARIA', 'DEFINITIVA', 'ESGOTADA', 'INCERTA', 'INTERROMPIDA');

CREATE TABLE "entregas_notificacao" (
  "id" UUID NOT NULL,
  "destinatario_id" UUID NOT NULL,
  "status" "StatusEntregaNotificacao" NOT NULL DEFAULT 'PENDENTE',
  "tentativas" INTEGER NOT NULL DEFAULT 0,
  "max_tentativas" INTEGER NOT NULL,
  "intervalos_minutos" INTEGER[] NOT NULL,
  "proxima_tentativa_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "primeira_tentativa_em" TIMESTAMPTZ(6),
  "ultima_tentativa_em" TIMESTAMPTZ(6),
  "execucao_id" UUID,
  "reserva_ate" TIMESTAMPTZ(6),
  "resultado" "ResultadoEntregaNotificacao",
  "pendencia_id" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "entregas_notificacao_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "entregas_notificacao_politica_check" CHECK (
    "max_tentativas" BETWEEN 1 AND 3 AND "tentativas" BETWEEN 0 AND "max_tentativas"
    AND cardinality("intervalos_minutos") = "max_tentativas" - 1
    AND 5 <= ALL("intervalos_minutos") AND 60 >= ALL("intervalos_minutos")
    AND array_position("intervalos_minutos", NULL) IS NULL
    AND (cardinality("intervalos_minutos") < 2 OR "intervalos_minutos"[1] < "intervalos_minutos"[2])
  ),
  CONSTRAINT "entregas_notificacao_reserva_check" CHECK (
    ("status" = 'PROCESSANDO' AND "execucao_id" IS NOT NULL AND "reserva_ate" IS NOT NULL)
    OR ("status" <> 'PROCESSANDO' AND "execucao_id" IS NULL AND "reserva_ate" IS NULL)
  ),
  CONSTRAINT "entregas_notificacao_datas_check" CHECK (
    ("tentativas" = 0 AND "primeira_tentativa_em" IS NULL AND "ultima_tentativa_em" IS NULL)
    OR ("tentativas" > 0 AND "primeira_tentativa_em" IS NOT NULL AND "ultima_tentativa_em" >= "primeira_tentativa_em")
  ),
  CONSTRAINT "entregas_notificacao_destinatario_id_fkey" FOREIGN KEY ("destinatario_id") REFERENCES "destinatarios_evento_notificacao"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "entregas_notificacao_pendencia_id_fkey" FOREIGN KEY ("pendencia_id") REFERENCES "pendencias_administrativas"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "entregas_notificacao_destinatario_id_key" ON "entregas_notificacao"("destinatario_id");
CREATE INDEX "entregas_notificacao_status_proxima_tentativa_em_idx" ON "entregas_notificacao"("status", "proxima_tentativa_em");
CREATE INDEX "entregas_notificacao_status_reserva_ate_idx" ON "entregas_notificacao"("status", "reserva_ate");

CREATE TABLE "tentativas_entrega_notificacao" (
  "id" UUID NOT NULL,
  "entrega_id" UUID NOT NULL,
  "numero" INTEGER NOT NULL CHECK ("numero" BETWEEN 1 AND 3),
  "execucao_id" UUID NOT NULL,
  "iniciada_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "finalizada_em" TIMESTAMPTZ(6),
  "resultado" "ResultadoEntregaNotificacao",
  CONSTRAINT "tentativas_entrega_notificacao_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "tentativas_entrega_notificacao_resultado_check" CHECK (("resultado" IS NULL AND "finalizada_em" IS NULL) OR ("resultado" IS NOT NULL AND "finalizada_em" >= "iniciada_em")),
  CONSTRAINT "tentativas_entrega_notificacao_entrega_id_fkey" FOREIGN KEY ("entrega_id") REFERENCES "entregas_notificacao"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "tentativas_entrega_notificacao_entrega_id_numero_key" ON "tentativas_entrega_notificacao"("entrega_id", "numero");
CREATE UNIQUE INDEX "tentativas_entrega_notificacao_execucao_id_key" ON "tentativas_entrega_notificacao"("execucao_id");

CREATE TABLE "reserva_processamento_notificacao" (
  "id" INTEGER NOT NULL CHECK ("id" = 1),
  "execucao_id" UUID,
  "reserva_ate" TIMESTAMPTZ(6),
  CONSTRAINT "reserva_processamento_notificacao_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "reserva_processamento_notificacao_check" CHECK (("execucao_id" IS NULL) = ("reserva_ate" IS NULL))
);
INSERT INTO "reserva_processamento_notificacao" ("id") VALUES (1);
ALTER TABLE "entregas_notificacao" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "tentativas_entrega_notificacao" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "reserva_processamento_notificacao" ENABLE ROW LEVEL SECURITY;
