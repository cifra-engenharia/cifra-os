-- 0003_cadastro_publico
-- Pendencias do autocadastro e tentativas usadas pelo rate limit.

CREATE TYPE "StatusCadastroPendente" AS ENUM (
  'PENDENTE',
  'CONFIRMADO',
  'EXPIRADO',
  'FALHA'
);

CREATE TYPE "CodigoFalhaCadastroPendente" AS ENUM (
  'AUTH_SIGNUP_FALHOU',
  'APP_METADATA_FALHOU',
  'COMPENSACAO_AUTH_FALHOU'
);

CREATE TYPE "ResultadoTentativaCadastroPublico" AS ENUM (
  'PERMITIDA',
  'BLOQUEADA_LIMITE_IP',
  'BLOQUEADA_LIMITE_CPF',
  'BLOQUEADA_LIMITE_IP_E_CPF'
);

CREATE TABLE "cadastros_pendentes" (
  "id" UUID NOT NULL,
  "funcionario_id" UUID NOT NULL,
  "auth_user_id" UUID,
  "email" VARCHAR(320) NOT NULL,
  "status" "StatusCadastroPendente" NOT NULL DEFAULT 'PENDENTE',
  "expira_em" TIMESTAMPTZ(6) NOT NULL DEFAULT (CURRENT_TIMESTAMP + INTERVAL '24 hours'),
  "reenvios_na_janela" SMALLINT NOT NULL DEFAULT 0,
  "janela_reenvios_iniciada_em" TIMESTAMPTZ(6),
  "ultimo_reenvio_em" TIMESTAMPTZ(6),
  "confirmado_em" TIMESTAMPTZ(6),
  "expirado_em" TIMESTAMPTZ(6),
  "falha_em" TIMESTAMPTZ(6),
  "codigo_falha" "CodigoFalhaCadastroPendente",
  "versao" INTEGER NOT NULL DEFAULT 1,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "cadastros_pendentes_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ck_cadastros_pendentes_email_lowercase" CHECK (
    "email" = lower("email")
  ),
  CONSTRAINT "ck_cadastros_pendentes_email_corporativo" CHECK (
    "email" ~ '^[^@[:space:]]+@cifraengenharia[.]com[.]br$'
  ),
  CONSTRAINT "ck_cadastros_pendentes_expiracao" CHECK (
    "expira_em" > "created_at"
  ),
  CONSTRAINT "ck_cadastros_pendentes_reenvios" CHECK (
    "reenvios_na_janela" BETWEEN 0 AND 3
  ),
  CONSTRAINT "ck_cadastros_pendentes_janela_reenvios" CHECK (
    (
      "reenvios_na_janela" = 0
      AND "janela_reenvios_iniciada_em" IS NULL
      AND "ultimo_reenvio_em" IS NULL
    )
    OR
    (
      "reenvios_na_janela" BETWEEN 1 AND 3
      AND "janela_reenvios_iniciada_em" IS NOT NULL
      AND "ultimo_reenvio_em" IS NOT NULL
      AND "ultimo_reenvio_em" >= "janela_reenvios_iniciada_em"
      AND "ultimo_reenvio_em" < "janela_reenvios_iniciada_em" + INTERVAL '24 hours'
    )
  ),
  CONSTRAINT "ck_cadastros_pendentes_status" CHECK (
    (
      "status" = 'PENDENTE'
      AND "confirmado_em" IS NULL
      AND "expirado_em" IS NULL
      AND "falha_em" IS NULL
      AND "codigo_falha" IS NULL
    )
    OR
    (
      "status" = 'CONFIRMADO'
      AND "auth_user_id" IS NOT NULL
      AND "confirmado_em" IS NOT NULL
      AND "expirado_em" IS NULL
      AND "falha_em" IS NULL
      AND "codigo_falha" IS NULL
    )
    OR
    (
      "status" = 'EXPIRADO'
      AND "confirmado_em" IS NULL
      AND "expirado_em" IS NOT NULL
      AND "falha_em" IS NULL
      AND "codigo_falha" IS NULL
    )
    OR
    (
      "status" = 'FALHA'
      AND "confirmado_em" IS NULL
      AND "expirado_em" IS NULL
      AND "falha_em" IS NOT NULL
      AND "codigo_falha" IS NOT NULL
    )
  ),
  CONSTRAINT "ck_cadastros_pendentes_versao" CHECK (
    "versao" >= 1
  )
);

CREATE TABLE "tentativas_cadastro_publico" (
  "id" UUID NOT NULL,
  "ip_hmac" CHAR(64) NOT NULL,
  "cpf_hmac" CHAR(64) NOT NULL,
  "resultado" "ResultadoTentativaCadastroPublico" NOT NULL,
  "request_id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "tentativas_cadastro_publico_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ck_tentativas_cadastro_ip_hmac" CHECK (
    "ip_hmac" ~ '^[0-9a-f]{64}$'
  ),
  CONSTRAINT "ck_tentativas_cadastro_cpf_hmac" CHECK (
    "cpf_hmac" ~ '^[0-9a-f]{64}$'
  )
);

CREATE UNIQUE INDEX "cadastros_pendentes_auth_user_id_key"
  ON "cadastros_pendentes"("auth_user_id");
CREATE UNIQUE INDEX "uq_cadastro_pendente_funcionario"
  ON "cadastros_pendentes"("funcionario_id")
  WHERE "status" = 'PENDENTE';
CREATE UNIQUE INDEX "uq_cadastro_pendente_email"
  ON "cadastros_pendentes"("email")
  WHERE "status" = 'PENDENTE';
CREATE INDEX "cadastros_pendentes_funcionario_status_idx"
  ON "cadastros_pendentes"("funcionario_id", "status");
CREATE INDEX "cadastros_pendentes_email_status_idx"
  ON "cadastros_pendentes"("email", "status");
CREATE INDEX "cadastros_pendentes_status_expira_em_idx"
  ON "cadastros_pendentes"("status", "expira_em");

CREATE UNIQUE INDEX "tentativas_cadastro_publico_request_id_key"
  ON "tentativas_cadastro_publico"("request_id");
CREATE INDEX "tentativas_cadastro_publico_ip_hmac_created_at_idx"
  ON "tentativas_cadastro_publico"("ip_hmac", "created_at");
CREATE INDEX "tentativas_cadastro_publico_cpf_hmac_created_at_idx"
  ON "tentativas_cadastro_publico"("cpf_hmac", "created_at");
CREATE INDEX "tentativas_cadastro_publico_resultado_created_at_idx"
  ON "tentativas_cadastro_publico"("resultado", "created_at");

ALTER TABLE "cadastros_pendentes"
  ADD CONSTRAINT "cadastros_pendentes_funcionario_id_fkey"
  FOREIGN KEY ("funcionario_id") REFERENCES "funcionarios"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "cadastros_pendentes" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "tentativas_cadastro_publico" ENABLE ROW LEVEL SECURITY;
