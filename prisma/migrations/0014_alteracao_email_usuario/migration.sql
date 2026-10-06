CREATE TYPE "StatusAlteracaoEmail" AS ENUM ('PREPARADA', 'COMPENSANDO', 'CONCLUIDA', 'FALHA_AUTH', 'COMPENSADA', 'INCONSISTENTE');
ALTER TABLE "usuarios" ADD COLUMN "bloqueio_tecnico_email" BOOLEAN NOT NULL DEFAULT false;
CREATE TABLE "alteracoes_email_usuarios" (
  "id" UUID NOT NULL,
  "usuario_id" UUID NOT NULL,
  "auth_user_id" UUID NOT NULL,
  "executor_id" UUID NOT NULL,
  "request_id" UUID NOT NULL,
  "email_anterior" VARCHAR(320) NOT NULL,
  "email_novo" VARCHAR(320) NOT NULL,
  "versao" INTEGER NOT NULL,
  "status" "StatusAlteracaoEmail" NOT NULL DEFAULT 'PREPARADA',
  "tentativas_auth" INTEGER NOT NULL DEFAULT 0,
  "tentativas_banco" INTEGER NOT NULL DEFAULT 0,
  "tentativas_compensacao" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "alteracoes_email_usuarios_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "alteracoes_email_usuario_fk" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "alteracoes_email_executor_fk" FOREIGN KEY ("executor_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "alteracoes_email_tentativas_check" CHECK (
    "tentativas_auth" BETWEEN 0 AND 3 AND "tentativas_banco" BETWEEN 0 AND 3
    AND "tentativas_compensacao" BETWEEN 0 AND 3 AND "versao" > 0),
  CONSTRAINT "alteracoes_email_enderecos_check" CHECK (
    "email_anterior" <> "email_novo" AND "email_novo" = lower("email_novo")
    AND "email_novo" ~ '^[^@[:space:]]+@cifraengenharia[.]com[.]br$')
);
CREATE INDEX "alteracoes_email_usuarios_usuario_id_created_at_idx" ON "alteracoes_email_usuarios"("usuario_id", "created_at");
CREATE INDEX "alteracoes_email_usuarios_status_idx" ON "alteracoes_email_usuarios"("status");
CREATE UNIQUE INDEX "alteracoes_email_usuario_em_aberto" ON "alteracoes_email_usuarios"("usuario_id")
  WHERE "status" IN ('PREPARADA', 'COMPENSANDO', 'INCONSISTENTE');
CREATE UNIQUE INDEX "alteracoes_email_endereco_reservado" ON "alteracoes_email_usuarios"(lower("email_novo"))
  WHERE "status" IN ('PREPARADA', 'COMPENSANDO', 'INCONSISTENTE');
ALTER TABLE "alteracoes_email_usuarios" ENABLE ROW LEVEL SECURITY;
