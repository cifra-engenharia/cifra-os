-- 0006_nome_fantasia_contratos
-- Adiciona o nome operacional obrigatório dos contratos.

ALTER TABLE "contratos"
  ADD COLUMN "nome_fantasia" VARCHAR(200) NOT NULL,
  ADD CONSTRAINT "ck_contratos_nome_fantasia"
    CHECK (length(trim("nome_fantasia")) > 0);
