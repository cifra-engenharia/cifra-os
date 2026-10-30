-- A timed-out create may still commit at the provider. Never retry a write or
-- close cleanup based on absence alone while that outcome remains unknown.
ALTER TABLE "substituicoes_admin" ADD COLUMN "criacao_incerta" BOOLEAN NOT NULL DEFAULT FALSE;
