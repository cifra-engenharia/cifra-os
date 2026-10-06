-- ADM-020: preserva dados existentes. Sem alterações de policies.
ALTER TYPE "AcaoHistoricoPendenciaAdministrativa" ADD VALUE 'ATRIBUICAO';
ALTER TYPE "AcaoHistoricoPendenciaAdministrativa" ADD VALUE 'COMENTARIO';
ALTER TYPE "AcaoHistoricoPendenciaAdministrativa" ADD VALUE 'RESOLUCAO';
ALTER TYPE "AcaoHistoricoPendenciaAdministrativa" ADD VALUE 'REABERTURA';

ALTER TABLE "pendencias_administrativas"
  ADD COLUMN "descricao_resolucao" VARCHAR(2000),
  ALTER COLUMN "primeira_ocorrencia_em" DROP NOT NULL,
  ALTER COLUMN "ultima_ocorrencia_em" DROP NOT NULL,
  DROP CONSTRAINT "ck_pendencia_contador",
  DROP CONSTRAINT "ck_pendencia_datas",
  ADD CONSTRAINT "ck_pendencia_contador" CHECK ("contador_recorrencia" >= 0 AND "versao" >= GREATEST(1, "contador_recorrencia")),
  ADD CONSTRAINT "ck_pendencia_datas" CHECK (
    ("contador_recorrencia" = 0 AND "anterior_id" IS NOT NULL AND "primeira_ocorrencia_em" IS NULL AND "ultima_ocorrencia_em" IS NULL)
    OR ("contador_recorrencia" > 0 AND "primeira_ocorrencia_em" IS NOT NULL AND "ultima_ocorrencia_em" IS NOT NULL AND "ultima_ocorrencia_em" >= "primeira_ocorrencia_em")
  );

-- Snapshot imutável do autor, preservado mesmo se usuario_id virar NULL.
ALTER TABLE "historico_pendencias_administrativas"
  ADD COLUMN "conteudo" VARCHAR(2000),
  ADD COLUMN "autor_id" UUID,
  DROP CONSTRAINT "ck_historico_pendencia_ocorrencia",
  ADD CONSTRAINT "ck_historico_pendencia_ocorrencia" CHECK (
    ("acao"::text IN ('CRIACAO', 'RECORRENCIA') AND "evento_id" IS NOT NULL AND "ocorrido_em" IS NOT NULL AND "descricao_ocorrencia" IS NOT NULL)
    OR ("acao"::text IN ('ATUALIZACAO', 'ATRIBUICAO', 'COMENTARIO', 'RESOLUCAO', 'REABERTURA') AND "evento_id" IS NULL AND "ocorrido_em" IS NULL AND "descricao_ocorrencia" IS NULL)
  ),
  ADD CONSTRAINT "ck_historico_pendencia_comentario" CHECK (
    "acao"::text <> 'COMENTARIO' OR ("autor_id" IS NOT NULL AND "conteudo" IS NOT NULL AND length(btrim("conteudo")) > 0)
  );
