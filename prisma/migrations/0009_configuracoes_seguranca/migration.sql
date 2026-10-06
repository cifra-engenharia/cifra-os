-- 0009_configuracoes_seguranca
-- Classifica eventos críticos e persiste a política capturada por sessão.

CREATE TYPE "CriticidadeAuditoria" AS ENUM ('NORMAL', 'ALTA');

ALTER TABLE "auditorias"
  ADD COLUMN "criticidade" "CriticidadeAuditoria" NOT NULL DEFAULT 'NORMAL';

CREATE TABLE "sessoes_aplicacao" (
  "session_id" UUID NOT NULL,
  "usuario_id" UUID NOT NULL,
  "iniciada_em" TIMESTAMPTZ(6) NOT NULL,
  "ultima_atividade_em" TIMESTAMPTZ(6) NOT NULL,
  "timeout_inatividade_minutos" INTEGER NOT NULL,
  "duracao_maxima_horas" INTEGER NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "sessoes_aplicacao_pkey" PRIMARY KEY ("session_id"),
  CONSTRAINT "sessoes_aplicacao_usuario_id_fkey"
    FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id")
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "ck_sessoes_aplicacao_timeout"
    CHECK ("timeout_inatividade_minutos" BETWEEN 30 AND 480),
  CONSTRAINT "ck_sessoes_aplicacao_duracao"
    CHECK ("duracao_maxima_horas" BETWEEN 1 AND 24),
  CONSTRAINT "ck_sessoes_aplicacao_coerencia"
    CHECK (("duracao_maxima_horas" * 60) >= "timeout_inatividade_minutos")
);

CREATE INDEX "sessoes_aplicacao_usuario_id_idx"
  ON "sessoes_aplicacao"("usuario_id");

CREATE INDEX "sessoes_aplicacao_ultima_atividade_em_idx"
  ON "sessoes_aplicacao"("ultima_atividade_em");

ALTER TABLE "sessoes_aplicacao" ENABLE ROW LEVEL SECURITY;
