-- Additive. The existing unique index uq_usuarios_admin_ativo remains intact.
CREATE TYPE "StatusSubstituicaoAdmin" AS ENUM ('PREPARADA','PRONTA','CONFIRMANDO','CANCELANDO','EXPIRANDO','CONCLUIDA','CANCELADA','EXPIRADA');
CREATE TABLE "substituicoes_admin" (
  "id" UUID PRIMARY KEY,
  "admin_origem_id" UUID NOT NULL REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "email" VARCHAR(320) NOT NULL,
  "auth_user_id" UUID NOT NULL UNIQUE,
  "status" "StatusSubstituicaoAdmin" NOT NULL DEFAULT 'PREPARADA',
  "expira_em" TIMESTAMPTZ(6) NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "versao" INTEGER NOT NULL DEFAULT 1,
  "geracao" INTEGER NOT NULL DEFAULT 0,
  "senha_hmac" CHAR(64),
  "credencial_expira_em" TIMESTAMPTZ(6),
  "credencial_usada_em" TIMESTAMPTZ(6),
  "tentativas_falhas" INTEGER NOT NULL DEFAULT 0,
  "tentativas_criacao" INTEGER NOT NULL DEFAULT 0,
  "tentativas_senha" INTEGER NOT NULL DEFAULT 0,
  "tentativas_exclusao" INTEGER NOT NULL DEFAULT 0,
  "identidade_confirmada" BOOLEAN NOT NULL DEFAULT FALSE,
  "senha_definida_em" TIMESTAMPTZ(6),
  "confirmacao_session_id" UUID,
  "sucessor_id" UUID REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "execucao_id" UUID,
  "reserva_ate" TIMESTAMPTZ(6),
  "inconsistente" BOOLEAN NOT NULL DEFAULT FALSE,
  "request_id" UUID NOT NULL,
  CONSTRAINT "ck_substituicao_prazos" CHECK ("expira_em" = "created_at" + INTERVAL '24 hours' AND ("credencial_expira_em" IS NULL OR "credencial_expira_em" <= "expira_em")),
  CONSTRAINT "ck_substituicao_contadores" CHECK ("versao" > 0 AND "geracao" >= 0 AND "tentativas_falhas" >= 0 AND "tentativas_criacao" BETWEEN 0 AND 3 AND "tentativas_senha" BETWEEN 0 AND 3 AND "tentativas_exclusao" BETWEEN 0 AND 3),
  CONSTRAINT "ck_substituicao_hmac" CHECK ("senha_hmac" IS NULL OR ("status" = 'PRONTA' AND "credencial_usada_em" IS NULL AND "senha_hmac" ~ '^[a-f0-9]{64}$')),
  CONSTRAINT "ck_substituicao_reserva" CHECK (("execucao_id" IS NULL) = ("reserva_ate" IS NULL)),
  CONSTRAINT "ck_substituicao_resultado" CHECK ("status" <> 'CONCLUIDA' OR ("sucessor_id" IS NOT NULL AND "senha_definida_em" IS NOT NULL AND "confirmacao_session_id" IS NOT NULL)),
  CONSTRAINT "ck_substituicao_email" CHECK ("email" = lower("email") AND "email" LIKE '%@cifraengenharia.com.br')
);
CREATE UNIQUE INDEX "uq_substituicao_aberta" ON "substituicoes_admin" ((true)) WHERE "status" IN ('PREPARADA','PRONTA','CONFIRMANDO','CANCELANDO','EXPIRANDO');
CREATE INDEX "substituicoes_admin_admin_origem_id_created_at_idx" ON "substituicoes_admin"("admin_origem_id","created_at");
CREATE INDEX "substituicoes_admin_email_idx" ON "substituicoes_admin"("email");
CREATE TABLE "sessoes_candidatura_admin" (
  "session_id" UUID PRIMARY KEY,
  "operacao_id" UUID NOT NULL REFERENCES "substituicoes_admin"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "auth_user_id" UUID NOT NULL,
  "geracao" INTEGER NOT NULL CHECK ("geracao" > 0),
  "iniciada_em" TIMESTAMPTZ(6) NOT NULL,
  "ultima_atividade_em" TIMESTAMPTZ(6) NOT NULL,
  "timeout_inatividade_minutos" INTEGER NOT NULL CHECK ("timeout_inatividade_minutos" > 0),
  "duracao_maxima_horas" INTEGER NOT NULL CHECK ("duracao_maxima_horas" > 0),
  UNIQUE("operacao_id","geracao")
);
CREATE INDEX "sessoes_candidatura_admin_operacao_id_idx" ON "sessoes_candidatura_admin"("operacao_id");
ALTER TABLE "substituicoes_admin" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "sessoes_candidatura_admin" ENABLE ROW LEVEL SECURITY;

-- Deferred: an atomic handover may transiently have zero active Admins.
-- A committed removal/inactivation of an active Admin must leave exactly one.
CREATE FUNCTION "preservar_admin_ativo"() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('admin.transfer', 0));
  IF (SELECT count(*) FROM "usuarios" WHERE "tipo_usuario" = 'ADMIN' AND "status" = 'ATIVO') <> 1 THEN
    RAISE EXCEPTION 'A operação deve preservar exatamente um Admin ativo.' USING ERRCODE = '23514', CONSTRAINT = 'ck_usuarios_preservar_admin_ativo';
  END IF;
  RETURN NULL;
END;
$$;
CREATE CONSTRAINT TRIGGER "ck_usuarios_preservar_admin_ativo"
AFTER UPDATE OR DELETE ON "usuarios"
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW WHEN (OLD."tipo_usuario" = 'ADMIN' AND OLD."status" = 'ATIVO')
EXECUTE FUNCTION "preservar_admin_ativo"();
