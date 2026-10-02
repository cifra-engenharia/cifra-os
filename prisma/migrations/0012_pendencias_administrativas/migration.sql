-- ADM-019: histórico operacional independente do autocadastro.
-- Aditiva; nenhuma alteração de dados ou permissões existentes.
CREATE TYPE "PrioridadePendenciaAdministrativa" AS ENUM ('BAIXA', 'MEDIA', 'ALTA', 'CRITICA');
CREATE TYPE "StatusPendenciaAdministrativa" AS ENUM ('ABERTA', 'EM_ANALISE', 'RESOLVIDA', 'CANCELADA');
CREATE TYPE "AcaoHistoricoPendenciaAdministrativa" AS ENUM ('CRIACAO', 'RECORRENCIA', 'ATUALIZACAO');

CREATE TABLE "pendencias_administrativas" (
  "id" UUID NOT NULL,
  "modulo" VARCHAR(100) NOT NULL,
  "tipo" VARCHAR(100) NOT NULL,
  "origem" VARCHAR(100) NOT NULL,
  "alvo" VARCHAR(200) NOT NULL,
  "prioridade" "PrioridadePendenciaAdministrativa" NOT NULL,
  "status" "StatusPendenciaAdministrativa" NOT NULL DEFAULT 'ABERTA',
  "descricao" VARCHAR(2000) NOT NULL,
  "responsavel_id" UUID,
  "anterior_id" UUID,
  "primeira_ocorrencia_em" TIMESTAMPTZ(6) NOT NULL,
  "ultima_ocorrencia_em" TIMESTAMPTZ(6) NOT NULL,
  "contador_recorrencia" INTEGER NOT NULL DEFAULT 1,
  "versao" INTEGER NOT NULL DEFAULT 1,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "pendencias_administrativas_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "pendencias_administrativas_responsavel_id_fkey" FOREIGN KEY ("responsavel_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "pendencias_administrativas_anterior_id_fkey" FOREIGN KEY ("anterior_id") REFERENCES "pendencias_administrativas"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ck_pendencia_contador" CHECK ("contador_recorrencia" > 0 AND "versao" >= "contador_recorrencia"),
  CONSTRAINT "ck_pendencia_datas" CHECK ("ultima_ocorrencia_em" >= "primeira_ocorrencia_em"),
  CONSTRAINT "ck_pendencia_descricao" CHECK (length(btrim("descricao")) > 0),
  CONSTRAINT "ck_pendencia_anterior" CHECK ("anterior_id" IS NULL OR "anterior_id" <> "id")
);

CREATE UNIQUE INDEX "pendencias_administrativas_anterior_id_key" ON "pendencias_administrativas"("anterior_id");
-- Defesa adicional aos locks do repository: uma única pendência em atendimento.
CREATE UNIQUE INDEX "uq_pendencia_administrativa_aberta" ON "pendencias_administrativas"("modulo", "tipo", "origem", "alvo") WHERE "status" IN ('ABERTA', 'EM_ANALISE');
CREATE INDEX "pendencias_administrativas_modulo_tipo_origem_alvo_created_at_idx" ON "pendencias_administrativas"("modulo", "tipo", "origem", "alvo", "created_at");
CREATE INDEX "pendencias_administrativas_status_prioridade_idx" ON "pendencias_administrativas"("status", "prioridade");
CREATE INDEX "pendencias_administrativas_responsavel_id_idx" ON "pendencias_administrativas"("responsavel_id");

CREATE TABLE "historico_pendencias_administrativas" (
  "id" UUID NOT NULL,
  "pendencia_id" UUID NOT NULL,
  "acao" "AcaoHistoricoPendenciaAdministrativa" NOT NULL,
  "evento_id" UUID,
  "ocorrido_em" TIMESTAMPTZ(6),
  "descricao_ocorrencia" VARCHAR(2000),
  "dados_anteriores" JSONB,
  "dados_novos" JSONB NOT NULL,
  "usuario_id" UUID,
  "request_id" UUID NOT NULL,
  "versao" INTEGER NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "historico_pendencias_administrativas_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "historico_pendencias_administrativas_pendencia_id_fkey" FOREIGN KEY ("pendencia_id") REFERENCES "pendencias_administrativas"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "historico_pendencias_administrativas_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "ck_historico_pendencia_versao" CHECK ("versao" > 0),
  CONSTRAINT "ck_historico_pendencia_ocorrencia" CHECK (
    ("acao" IN ('CRIACAO', 'RECORRENCIA') AND "evento_id" IS NOT NULL AND "ocorrido_em" IS NOT NULL AND "descricao_ocorrencia" IS NOT NULL)
    OR ("acao" = 'ATUALIZACAO' AND "evento_id" IS NULL AND "ocorrido_em" IS NULL AND "descricao_ocorrencia" IS NULL)
  )
);

CREATE UNIQUE INDEX "historico_pendencias_administrativas_evento_id_key" ON "historico_pendencias_administrativas"("evento_id");
CREATE UNIQUE INDEX "historico_pendencias_administrativas_pendencia_id_versao_key" ON "historico_pendencias_administrativas"("pendencia_id", "versao");
CREATE INDEX "historico_pendencias_administrativas_request_id_idx" ON "historico_pendencias_administrativas"("request_id");
CREATE INDEX "historico_pendencias_administrativas_usuario_id_idx" ON "historico_pendencias_administrativas"("usuario_id");

-- Sem policies: nenhuma leitura/escrita direta aprovada pela Data API.
ALTER TABLE "pendencias_administrativas" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "historico_pendencias_administrativas" ENABLE ROW LEVEL SECURITY;
