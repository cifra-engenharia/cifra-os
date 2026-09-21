-- 0007_configuracoes_tipadas
-- Persiste somente valores sobrescritos do catálogo oficial definido em código.

CREATE TABLE "configuracoes" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "chave" VARCHAR(150) NOT NULL,
  "valor" JSONB NOT NULL,
  "versao" INTEGER NOT NULL DEFAULT 1,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "configuracoes_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "configuracoes_chave_key" UNIQUE ("chave"),
  CONSTRAINT "ck_configuracoes_chave"
    CHECK (length(trim("chave")) > 0),
  CONSTRAINT "ck_configuracoes_valor_escalar"
    CHECK (jsonb_typeof("valor") IN ('boolean', 'number', 'string')),
  CONSTRAINT "ck_configuracoes_versao"
    CHECK ("versao" > 0)
);
