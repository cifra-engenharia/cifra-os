ALTER TABLE "alteracoes_email_usuarios"
  ADD COLUMN "auth_tentativa_id" UUID,
  ADD COLUMN "auth_email_alvo" VARCHAR(320),
  ADD COLUMN "auth_escrita_incerta" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "auth_legado_incerto" BOOLEAN NOT NULL DEFAULT false;
-- Existing interrupted writes have no provider marker. Do not invent proof.
UPDATE "alteracoes_email_usuarios" SET "auth_legado_incerto" = true
WHERE "status" IN ('PREPARADA','COMPENSANDO','INCONSISTENTE')
  AND ("tentativas_auth" > 0 OR "tentativas_compensacao" > 0);
ALTER TABLE "alteracoes_email_usuarios" ADD CONSTRAINT "ck_email_prova_auth" CHECK (
  ("auth_tentativa_id" IS NULL) = ("auth_email_alvo" IS NULL)
  AND (NOT "auth_escrita_incerta" OR "auth_tentativa_id" IS NOT NULL)
  AND ("auth_email_alvo" IS NULL OR "auth_email_alvo" IN ("email_anterior", "email_novo"))
);
