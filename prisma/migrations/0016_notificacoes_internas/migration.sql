-- Additive internal inbox. No existing data or producer policy is changed.
CREATE TYPE "StatusNotificacao" AS ENUM ('NOVA', 'LIDA', 'ARQUIVADA');
CREATE TYPE "CriticidadeNotificacao" AS ENUM ('NORMAL', 'ALTA');

CREATE TABLE "notificacoes" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "destinatario_id" UUID NOT NULL,
  "titulo" VARCHAR(200) NOT NULL,
  "conteudo" VARCHAR(2000) NOT NULL,
  "criticidade" "CriticidadeNotificacao" NOT NULL DEFAULT 'NORMAL',
  "status" "StatusNotificacao" NOT NULL DEFAULT 'NOVA',
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lida_em" TIMESTAMPTZ(6),
  "arquivada_em" TIMESTAMPTZ(6),
  CONSTRAINT "notificacoes_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "notificacoes_destinatario_id_fkey" FOREIGN KEY ("destinatario_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ck_notificacoes_conteudo" CHECK (length(trim("titulo")) > 0 AND length(trim("conteudo")) > 0),
  CONSTRAINT "ck_notificacoes_estado" CHECK (
    ("status" = 'NOVA' AND "lida_em" IS NULL AND "arquivada_em" IS NULL) OR
    ("status" = 'LIDA' AND "lida_em" IS NOT NULL AND "arquivada_em" IS NULL) OR
    ("status" = 'ARQUIVADA' AND "lida_em" IS NOT NULL AND "arquivada_em" IS NOT NULL AND "arquivada_em" >= "lida_em")
  )
);
CREATE INDEX "notificacoes_destinatario_id_created_at_id_idx" ON "notificacoes"("destinatario_id", "created_at", "id");
CREATE INDEX "notificacoes_destinatario_id_status_created_at_id_idx" ON "notificacoes"("destinatario_id", "status", "created_at", "id");

-- Backend identity and recipient scoping are mandatory; no Data API policy.
ALTER TABLE "notificacoes" ENABLE ROW LEVEL SECURITY;
