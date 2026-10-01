-- Additive evolution: legacy events remain unchanged, with no invented summary.
ALTER TABLE "auditorias" ADD COLUMN "resumo" VARCHAR(255);

CREATE INDEX "auditorias_request_id_idx" ON "auditorias" ("request_id");
