-- Additive: existing clients retain NULL and their names/statuses.
ALTER TABLE "clientes" ADD COLUMN "cnpj" VARCHAR(14);
CREATE UNIQUE INDEX "clientes_cnpj_key" ON "clientes"("cnpj");
