-- 0004_remodelagem_funcionarios
-- Separa a pessoa, seus vínculos empregatícios e o histórico de cargo/centro de custo.

BEGIN;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "funcionarios" LIMIT 1) THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = '0004_remodelagem_funcionarios interrompida: existem registros em funcionarios; nenhuma conversão automática foi aprovada.';
  END IF;
END
$$;

CREATE TYPE "SexoFuncionario" AS ENUM (
  'MASCULINO',
  'FEMININO'
);

CREATE TYPE "OrigemMovimentacaoFuncionario" AS ENUM (
  'IMPORTACAO',
  'MANUAL'
);

ALTER TABLE "funcionarios"
  ADD COLUMN "logradouro" VARCHAR(200) NOT NULL,
  ADD COLUMN "endereco" VARCHAR(200) NOT NULL,
  ADD COLUMN "bairro" VARCHAR(100) NOT NULL,
  ADD COLUMN "cidade" VARCHAR(100) NOT NULL,
  ADD COLUMN "telefone" VARCHAR(20) NOT NULL,
  ADD COLUMN "celular" VARCHAR(20) NOT NULL,
  ADD COLUMN "cep" VARCHAR(8) NOT NULL,
  ADD COLUMN "sexo" "SexoFuncionario" NOT NULL,
  ADD COLUMN "possui_deficiencia" BOOLEAN NOT NULL,
  ADD COLUMN "data_nascimento" DATE NOT NULL;

ALTER TABLE "funcionarios"
  DROP CONSTRAINT "funcionarios_cargo_id_fkey",
  DROP CONSTRAINT "funcionarios_contrato_id_fkey";

DROP INDEX "funcionarios_cargo_id_idx";
DROP INDEX "funcionarios_contrato_id_idx";
DROP INDEX "funcionarios_ativo_idx";

ALTER TABLE "funcionarios"
  DROP COLUMN "cargo_id",
  DROP COLUMN "contrato_id",
  DROP COLUMN "ativo";

CREATE TABLE "vinculos_funcionarios" (
  "id" UUID NOT NULL,
  "funcionario_id" UUID NOT NULL,
  "codigo" VARCHAR(100) NOT NULL,
  "data_admissao" DATE NOT NULL,
  "data_desligamento" DATE,
  "prazo_experiencia_dias" INTEGER NOT NULL,
  "fim_prazo_experiencia" DATE NOT NULL,
  "prorrogacao_dias" INTEGER NOT NULL,
  "fim_prorrogacao" DATE NOT NULL,
  "versao" INTEGER NOT NULL DEFAULT 1,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "vinculos_funcionarios_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ck_vinculos_funcionarios_versao" CHECK ("versao" >= 1)
);

CREATE TABLE "movimentacoes_funcionarios" (
  "vinculo_id" UUID NOT NULL,
  "cargo_id" UUID,
  "contrato_id" UUID,
  "inicio_em" TIMESTAMPTZ(6) NOT NULL,
  "fim_em" TIMESTAMPTZ(6),
  "origem" "OrigemMovimentacaoFuncionario" NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "movimentacoes_funcionarios_pkey" PRIMARY KEY ("vinculo_id", "inicio_em")
);

CREATE UNIQUE INDEX "vinculos_funcionarios_codigo_key"
  ON "vinculos_funcionarios"("codigo");
CREATE UNIQUE INDEX "uq_vinculo_funcionario_ativo"
  ON "vinculos_funcionarios"("funcionario_id")
  WHERE "data_desligamento" IS NULL;
CREATE INDEX "vinculos_funcionarios_funcionario_id_idx"
  ON "vinculos_funcionarios"("funcionario_id");
CREATE INDEX "vinculos_funcionarios_data_desligamento_idx"
  ON "vinculos_funcionarios"("data_desligamento");

CREATE UNIQUE INDEX "uq_movimentacao_funcionario_atual"
  ON "movimentacoes_funcionarios"("vinculo_id")
  WHERE "fim_em" IS NULL;
CREATE INDEX "movimentacoes_funcionarios_cargo_id_idx"
  ON "movimentacoes_funcionarios"("cargo_id");
CREATE INDEX "movimentacoes_funcionarios_contrato_id_idx"
  ON "movimentacoes_funcionarios"("contrato_id");
CREATE INDEX "movimentacoes_funcionarios_fim_em_idx"
  ON "movimentacoes_funcionarios"("fim_em");

ALTER TABLE "vinculos_funcionarios"
  ADD CONSTRAINT "vinculos_funcionarios_funcionario_id_fkey"
  FOREIGN KEY ("funcionario_id") REFERENCES "funcionarios"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "movimentacoes_funcionarios"
  ADD CONSTRAINT "movimentacoes_funcionarios_vinculo_id_fkey"
  FOREIGN KEY ("vinculo_id") REFERENCES "vinculos_funcionarios"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "movimentacoes_funcionarios"
  ADD CONSTRAINT "movimentacoes_funcionarios_cargo_id_fkey"
  FOREIGN KEY ("cargo_id") REFERENCES "cargos"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "movimentacoes_funcionarios"
  ADD CONSTRAINT "movimentacoes_funcionarios_contrato_id_fkey"
  FOREIGN KEY ("contrato_id") REFERENCES "contratos"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "vinculos_funcionarios" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "movimentacoes_funcionarios" ENABLE ROW LEVEL SECURITY;

COMMIT;
