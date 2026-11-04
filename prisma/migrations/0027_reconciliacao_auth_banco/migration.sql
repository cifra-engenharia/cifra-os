CREATE TABLE "tentativas_reconciliacao" (
  "id" UUID PRIMARY KEY,
  "origem" VARCHAR(20) NOT NULL,
  "operacao_id" UUID NOT NULL,
  "email_id" UUID REFERENCES "alteracoes_email_usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "substituicao_id" UUID REFERENCES "substituicoes_admin"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "acao" VARCHAR(30) NOT NULL,
  "executor_id" UUID NOT NULL REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "versao" INTEGER NOT NULL CHECK ("versao" > 0),
  "request_id" UUID NOT NULL,
  "etapa" VARCHAR(20) NOT NULL DEFAULT 'CONSULTA',
  "resultado" VARCHAR(20),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "ck_reconciliacao_origem" CHECK (
    ("origem" = 'EMAIL' AND "email_id" IS NOT NULL AND "email_id" = "operacao_id" AND "substituicao_id" IS NULL AND "acao" IN ('RESTAURAR_EMAIL','CONCLUIR_EMAIL')) OR
    ("origem" = 'SUBSTITUICAO' AND "substituicao_id" IS NOT NULL AND "substituicao_id" = "operacao_id" AND "email_id" IS NULL AND "acao" = 'RETOMAR_SUBSTITUICAO')
  ),
  CONSTRAINT "ck_reconciliacao_etapa" CHECK (
    "etapa" = 'CONSULTA' OR ("origem" = 'EMAIL' AND "etapa" = 'EMAIL') OR
    ("origem" = 'SUBSTITUICAO' AND "etapa" IN ('CRIACAO','EXCLUSAO'))
  ),
  CONSTRAINT "ck_reconciliacao_resultado" CHECK ("resultado" IN ('CONCLUIDA','INVESTIGAR','FALHA','INCERTA'))
);
CREATE INDEX "tentativas_reconciliacao_origem_operacao_id_created_at_idx"
  ON "tentativas_reconciliacao"("origem","operacao_id","created_at");
CREATE UNIQUE INDEX "uq_reconciliacao_pendente" ON "tentativas_reconciliacao"("origem","operacao_id")
  WHERE "resultado" IS NULL OR "resultado" = 'INCERTA';
ALTER TABLE "tentativas_reconciliacao" ENABLE ROW LEVEL SECURITY;
