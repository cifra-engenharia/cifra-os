-- DAN-75: preservar datas existentes antes de permitir cadastros incompletos.
ALTER TABLE "contratos" ADD COLUMN "dt_inicio_vig_cont" DATE;
UPDATE "contratos" SET "dt_inicio_vig_cont" = "dt_inicio_cont";
ALTER TABLE "contratos"
  ALTER COLUMN "codigo" DROP NOT NULL,
  ALTER COLUMN "estado_id" DROP NOT NULL,
  ALTER COLUMN "contrato" DROP NOT NULL,
  ALTER COLUMN "nome_fantasia" DROP NOT NULL,
  ALTER COLUMN "gestor_id" DROP NOT NULL,
  ALTER COLUMN "diretor_id" DROP NOT NULL,
  ALTER COLUMN "cliente_id" DROP NOT NULL,
  ALTER COLUMN "dt_inicio_cont" DROP NOT NULL,
  ALTER COLUMN "dt_enc_exec" DROP NOT NULL,
  ALTER COLUMN "dt_enc_vig_cont" DROP NOT NULL,
  ALTER COLUMN "valor_contratual" DROP NOT NULL,
  DROP COLUMN "renovavel",
  ADD CONSTRAINT "ck_contratos_datas_vigencia" CHECK ("dt_inicio_vig_cont" <= "dt_enc_vig_cont");
-- Checks existentes aceitam NULL; o índice único parcial continua protegendo
-- códigos informados entre ativos. Auditorias históricas não são alteradas.
