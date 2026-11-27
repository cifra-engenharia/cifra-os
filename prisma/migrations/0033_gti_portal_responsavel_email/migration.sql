ALTER TABLE "portais"
  ADD COLUMN "responsavel_email" VARCHAR(254),
  ADD CONSTRAINT "portais_responsavel_exclusivo_check"
    CHECK ("responsavel_id" IS NULL OR "responsavel_email" IS NULL);
