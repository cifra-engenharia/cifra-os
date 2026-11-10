-- Preserve every delivery and attempt; automatic policy remains capped at three.
ALTER TABLE "entregas_notificacao" ADD COLUMN "tentativas_manuais" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "entregas_notificacao" DROP CONSTRAINT "entregas_notificacao_politica_check";
ALTER TABLE "entregas_notificacao" ADD CONSTRAINT "entregas_notificacao_politica_check" CHECK (
  "max_tentativas" BETWEEN 1 AND 3
  AND "tentativas_manuais" BETWEEN 0 AND "tentativas"
  AND "tentativas" - "tentativas_manuais" BETWEEN 0 AND "max_tentativas"
  AND cardinality("intervalos_minutos") = "max_tentativas" - 1
  AND 5 <= ALL("intervalos_minutos") AND 60 >= ALL("intervalos_minutos")
  AND array_position("intervalos_minutos", NULL) IS NULL
  AND (cardinality("intervalos_minutos") < 2 OR "intervalos_minutos"[1] < "intervalos_minutos"[2])
);
ALTER TABLE "tentativas_entrega_notificacao" DROP CONSTRAINT "tentativas_entrega_notificacao_numero_check";
ALTER TABLE "tentativas_entrega_notificacao" ADD CONSTRAINT "tentativas_entrega_notificacao_numero_check" CHECK ("numero" >= 1);
CREATE TABLE "reenvios_notificacao" (
  "id" UUID PRIMARY KEY,
  "entrega_id" UUID NOT NULL REFERENCES "entregas_notificacao"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "executor_id" UUID NOT NULL REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "numero" INTEGER NOT NULL CHECK ("numero" >= 2),
  "conferencia" VARCHAR(500) NOT NULL,
  "aceita_risco" BOOLEAN NOT NULL,
  "request_id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "resultado" "ResultadoEntregaNotificacao",
  "finalizada_em" TIMESTAMPTZ(6),
  CONSTRAINT "reenvios_notificacao_resultado_check" CHECK (
    ("resultado" IS NULL AND "finalizada_em" IS NULL)
    OR ("resultado" IS NOT NULL AND "finalizada_em" >= "created_at")
  )
);
CREATE UNIQUE INDEX "reenvios_notificacao_entrega_id_numero_key" ON "reenvios_notificacao"("entrega_id", "numero");
CREATE UNIQUE INDEX "reenvios_notificacao_aberto_key" ON "reenvios_notificacao"("entrega_id") WHERE "finalizada_em" IS NULL;
ALTER TABLE "reenvios_notificacao" ENABLE ROW LEVEL SECURITY;
