-- A credencial é armazenada somente como HMAC. Registros históricos permanecem legíveis.
ALTER TABLE "redefinicoes_senha"
  ADD COLUMN "senha_hmac" CHAR(64);

-- A configuração de segurança permite até cinco falhas.
ALTER TABLE "redefinicoes_senha"
  DROP CONSTRAINT "ck_redefinicoes_tentativas";
ALTER TABLE "redefinicoes_senha"
  ADD CONSTRAINT "ck_redefinicoes_tentativas"
  CHECK ("tentativas_falhas" BETWEEN 0 AND 5);

ALTER TABLE "redefinicoes_senha"
  ADD CONSTRAINT "ck_redefinicoes_senha_hmac"
  CHECK ("senha_hmac" IS NULL OR "senha_hmac" ~ '^[a-f0-9]{64}$');

CREATE TABLE "tentativas_senha_temporaria" (
  "id" UUID NOT NULL,
  "ip_hmac" CHAR(64) NOT NULL,
  "identidade_hmac" CHAR(64) NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "tentativas_senha_temporaria_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "tentativas_senha_temporaria_ip_hmac_created_at_idx"
  ON "tentativas_senha_temporaria" ("ip_hmac", "created_at");
CREATE INDEX "tentativas_senha_temporaria_identidade_hmac_created_at_idx"
  ON "tentativas_senha_temporaria" ("identidade_hmac", "created_at");

ALTER TABLE "tentativas_senha_temporaria" ENABLE ROW LEVEL SECURITY;
