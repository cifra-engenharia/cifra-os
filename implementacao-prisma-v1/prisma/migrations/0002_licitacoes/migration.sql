-- 0002_licitacoes
-- Clientes, contratos, vigência e vínculo opcional do funcionário ao contrato.

CREATE TYPE "SituacaoContrato" AS ENUM (
  'ATIVO',
  'SUSPENSO',
  'ENCERRADO',
  'RESCINDIDO'
);

CREATE TYPE "StatusVigencia" AS ENUM (
  'NAO_INICIADO',
  'REGULAR',
  'A_VENCER',
  'VENCIDO'
);

CREATE TYPE "SemaforoVigencia" AS ENUM (
  'VERDE',
  'AMARELO',
  'LARANJA',
  'VERMELHO'
);

CREATE TABLE "clientes" (
  "id" UUID NOT NULL,
  "nome" VARCHAR(200) NOT NULL,
  "nome_normalizado" VARCHAR(200) NOT NULL,
  "ativo" BOOLEAN NOT NULL DEFAULT true,
  "versao" INTEGER NOT NULL DEFAULT 1,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "clientes_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ck_clientes_nome" CHECK (length(trim("nome")) > 0),
  CONSTRAINT "ck_clientes_nome_normalizado" CHECK (length(trim("nome_normalizado")) > 0),
  CONSTRAINT "ck_clientes_versao" CHECK ("versao" >= 1)
);

CREATE TABLE "contratos" (
  "id" UUID NOT NULL,
  "codigo" VARCHAR(100) NOT NULL,
  "estado_id" UUID NOT NULL,
  "contrato" VARCHAR(200) NOT NULL,
  "gestor_id" UUID NOT NULL,
  "diretor_id" UUID NOT NULL,
  "cliente_id" UUID NOT NULL,
  "dt_inicio_cont" DATE NOT NULL,
  "dt_enc_exec" DATE NOT NULL,
  "dt_enc_vig_cont" DATE NOT NULL,
  "situacao" "SituacaoContrato" NOT NULL DEFAULT 'ATIVO',
  "renovavel" BOOLEAN,
  "reajuste_disp" BOOLEAN,
  "adt_recomendado" BOOLEAN,
  "valor_contratual" DECIMAL(18,2) NOT NULL,
  "saldo_estimado" DECIMAL(18,2),
  "perc_executado" DECIMAL(5,2),
  "tp_garantia" VARCHAR(100),
  "valor_garantia" DECIMAL(18,2),
  "vig_garantia" DATE,
  "nv_alerta" SMALLINT,
  "obs" TEXT,
  "ativo" BOOLEAN NOT NULL DEFAULT true,
  "versao" INTEGER NOT NULL DEFAULT 1,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "contratos_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ck_contratos_codigo_nao_vazio" CHECK (length(trim("codigo")) > 0),
  CONSTRAINT "ck_contratos_codigo_lowercase" CHECK ("codigo" = lower("codigo")),
  CONSTRAINT "ck_contratos_codigo_sem_espaco" CHECK ("codigo" !~ '\s'),
  CONSTRAINT "ck_contratos_nome" CHECK (length(trim("contrato")) > 0),
  CONSTRAINT "ck_contratos_datas" CHECK (
    "dt_inicio_cont" <= "dt_enc_exec"
    AND "dt_enc_exec" <= "dt_enc_vig_cont"
  ),
  CONSTRAINT "ck_contratos_nv_alerta" CHECK (
    "nv_alerta" IS NULL OR "nv_alerta" BETWEEN 1 AND 5
  ),
  CONSTRAINT "ck_contratos_valor" CHECK ("valor_contratual" >= 0),
  CONSTRAINT "ck_contratos_saldo" CHECK ("saldo_estimado" IS NULL OR "saldo_estimado" >= 0),
  CONSTRAINT "ck_contratos_percentual" CHECK (
    "perc_executado" IS NULL OR "perc_executado" BETWEEN 0 AND 100
  ),
  CONSTRAINT "ck_contratos_valor_garantia" CHECK (
    "valor_garantia" IS NULL OR "valor_garantia" >= 0
  ),
  CONSTRAINT "ck_contratos_versao" CHECK ("versao" >= 1)
);

CREATE TABLE "faixas_vigencia" (
  "id" UUID NOT NULL,
  "ordem" INTEGER NOT NULL,
  "dias_min" INTEGER NOT NULL,
  "dias_max" INTEGER,
  "status_vigencia" "StatusVigencia" NOT NULL,
  "semaforo" "SemaforoVigencia" NOT NULL,
  "ativo" BOOLEAN NOT NULL DEFAULT true,
  "versao" INTEGER NOT NULL DEFAULT 1,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "faixas_vigencia_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ck_faixas_ordem" CHECK ("ordem" >= 1),
  CONSTRAINT "ck_faixas_dias_min" CHECK ("dias_min" >= 0),
  CONSTRAINT "ck_faixas_intervalo" CHECK (
    "dias_max" IS NULL OR "dias_min" <= "dias_max"
  ),
  CONSTRAINT "ck_faixas_status_configuravel" CHECK (
    "status_vigencia" IN ('REGULAR', 'A_VENCER')
  ),
  CONSTRAINT "ck_faixas_versao" CHECK ("versao" >= 1)
);

ALTER TABLE "funcionarios"
  ADD COLUMN "contrato_id" UUID;

CREATE UNIQUE INDEX "clientes_nome_normalizado_key"
  ON "clientes"("nome_normalizado");
CREATE INDEX "clientes_ativo_idx" ON "clientes"("ativo");

CREATE UNIQUE INDEX "uq_contratos_codigo_ativo"
  ON "contratos"("codigo")
  WHERE "ativo" = true;
CREATE INDEX "contratos_estado_id_idx" ON "contratos"("estado_id");
CREATE INDEX "contratos_cliente_id_idx" ON "contratos"("cliente_id");
CREATE INDEX "contratos_gestor_id_idx" ON "contratos"("gestor_id");
CREATE INDEX "contratos_diretor_id_idx" ON "contratos"("diretor_id");
CREATE INDEX "contratos_ativo_situacao_idx" ON "contratos"("ativo", "situacao");
CREATE INDEX "contratos_dt_enc_vig_cont_idx" ON "contratos"("dt_enc_vig_cont");

CREATE UNIQUE INDEX "uq_faixas_ordem_ativa"
  ON "faixas_vigencia"("ordem")
  WHERE "ativo" = true;
CREATE INDEX "faixas_ativo_ordem_idx" ON "faixas_vigencia"("ativo", "ordem");

CREATE INDEX "funcionarios_contrato_id_idx" ON "funcionarios"("contrato_id");

ALTER TABLE "contratos"
  ADD CONSTRAINT "contratos_estado_id_fkey"
  FOREIGN KEY ("estado_id") REFERENCES "estados"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "contratos"
  ADD CONSTRAINT "contratos_cliente_id_fkey"
  FOREIGN KEY ("cliente_id") REFERENCES "clientes"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "contratos"
  ADD CONSTRAINT "contratos_gestor_id_fkey"
  FOREIGN KEY ("gestor_id") REFERENCES "funcionarios"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "contratos"
  ADD CONSTRAINT "contratos_diretor_id_fkey"
  FOREIGN KEY ("diretor_id") REFERENCES "funcionarios"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "funcionarios"
  ADD CONSTRAINT "funcionarios_contrato_id_fkey"
  FOREIGN KEY ("contrato_id") REFERENCES "contratos"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

-- Impede sobreposição entre faixas ativas.
-- Tipos range inteiros já possuem suporte GiST no PostgreSQL.
ALTER TABLE "faixas_vigencia"
  ADD CONSTRAINT "ex_faixas_vigencia_sem_sobreposicao"
  EXCLUDE USING gist (
    int4range(
      "dias_min",
      CASE
        WHEN "dias_max" IS NULL THEN NULL
        ELSE "dias_max" + 1
      END,
      '[)'
    ) WITH &&
  )
  WHERE ("ativo" = true);

ALTER TABLE "clientes" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "contratos" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "faixas_vigencia" ENABLE ROW LEVEL SECURITY;
