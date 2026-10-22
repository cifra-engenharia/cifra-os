-- Additive event policy snapshot; no delivery state or SMTP processing.
CREATE TABLE "eventos_notificacao" (
  "id" UUID NOT NULL,
  "tipo" VARCHAR(100) NOT NULL,
  "alvo_id" UUID NOT NULL,
  "ocorrido_em" TIMESTAMPTZ(6) NOT NULL,
  "actor_id" UUID,
  "request_id" UUID NOT NULL,
  "politica_versao" INTEGER NOT NULL,
  "obrigatorio" BOOLEAN NOT NULL,
  "pendencia_em_falha" BOOLEAN NOT NULL,
  "situacao_configuracao" VARCHAR(50) NOT NULL,
  "titulo" VARCHAR(200) NOT NULL,
  "conteudo" VARCHAR(2000) NOT NULL,
  "pendencia_id" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "eventos_notificacao_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "eventos_notificacao_alvo_id_fkey" FOREIGN KEY ("alvo_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "eventos_notificacao_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "eventos_notificacao_pendencia_id_fkey" FOREIGN KEY ("pendencia_id") REFERENCES "pendencias_administrativas"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ck_eventos_notificacao_politica" CHECK ("politica_versao" = 1 AND "obrigatorio" AND "pendencia_em_falha"),
  CONSTRAINT "ck_eventos_notificacao_tipo" CHECK (
    ("tipo" = 'ADMIN_RECUPERADO' AND "pendencia_id" IS NULL AND "situacao_configuracao" = 'COMPLETA') OR
    ("tipo" = 'VINCULO_ENCERRADO_USUARIO_ATIVO' AND "pendencia_id" IS NOT NULL AND "situacao_configuracao" IN ('COMPLETA', 'SEM_DESTINATARIOS_EMAIL'))
  ),
  CONSTRAINT "ck_eventos_notificacao_texto" CHECK (length(trim("titulo")) > 0 AND length(trim("conteudo")) > 0)
);
CREATE INDEX "eventos_notificacao_tipo_created_at_idx" ON "eventos_notificacao"("tipo", "created_at");

CREATE TABLE "destinatarios_evento_notificacao" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "evento_id" UUID NOT NULL,
  "canal" VARCHAR(10) NOT NULL,
  "usuario_id" UUID,
  "email" VARCHAR(320),
  "notificacao_id" UUID,
  CONSTRAINT "destinatarios_evento_notificacao_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "destinatarios_evento_notificacao_evento_id_fkey" FOREIGN KEY ("evento_id") REFERENCES "eventos_notificacao"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "destinatarios_evento_notificacao_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "destinatarios_evento_notificacao_notificacao_id_fkey" FOREIGN KEY ("notificacao_id") REFERENCES "notificacoes"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ck_destinatarios_evento_canal" CHECK (
    ("canal" = 'ERP' AND "usuario_id" IS NOT NULL AND "notificacao_id" IS NOT NULL AND "email" IS NULL) OR
    ("canal" = 'EMAIL' AND "notificacao_id" IS NULL AND "email" IS NOT NULL AND length(trim("email")) > 0)
  )
);
CREATE UNIQUE INDEX "destinatarios_evento_notificacao_notificacao_id_key" ON "destinatarios_evento_notificacao"("notificacao_id");
CREATE INDEX "destinatarios_evento_notificacao_evento_id_idx" ON "destinatarios_evento_notificacao"("evento_id");
CREATE UNIQUE INDEX "uq_destinatario_evento_erp" ON "destinatarios_evento_notificacao"("evento_id", "usuario_id") WHERE "canal" = 'ERP';
CREATE UNIQUE INDEX "uq_destinatario_evento_email" ON "destinatarios_evento_notificacao"("evento_id", "email") WHERE "canal" = 'EMAIL';
ALTER TABLE "eventos_notificacao" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "destinatarios_evento_notificacao" ENABLE ROW LEVEL SECURITY;
