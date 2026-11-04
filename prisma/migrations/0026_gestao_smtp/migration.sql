-- Administrative metadata is separate from encrypted envelopes. No old value is retained.
CREATE TABLE "secret_gestao" (
  "secret_id" UUID PRIMARY KEY REFERENCES "secrets"("id") ON DELETE RESTRICT,
  "versao" INTEGER NOT NULL CHECK ("versao" > 0),
  "revisao" INTEGER NOT NULL CHECK ("revisao" >= "versao"),
  "status" VARCHAR(10) NOT NULL CHECK ("status" IN ('VALIDA', 'INVALIDA')),
  "ativa" BOOLEAN NOT NULL DEFAULT false,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  "validated_at" TIMESTAMPTZ(6) NOT NULL,
  "responsavel_id" UUID NOT NULL REFERENCES "usuarios"("id") ON DELETE RESTRICT
);
CREATE TABLE "secret_versoes" (
  "secret_id" UUID NOT NULL REFERENCES "secrets"("id") ON DELETE RESTRICT,
  "versao" INTEGER NOT NULL CHECK ("versao" > 0),
  "status" VARCHAR(10) NOT NULL CHECK ("status" IN ('VALIDA', 'INVALIDA')),
  "created_at" TIMESTAMPTZ(6) NOT NULL,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  "validated_at" TIMESTAMPTZ(6) NOT NULL,
  "responsavel_id" UUID NOT NULL REFERENCES "usuarios"("id") ON DELETE RESTRICT,
  PRIMARY KEY ("secret_id", "versao")
);
ALTER TABLE "secret_gestao" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "secret_versoes" ENABLE ROW LEVEL SECURITY;
