BEGIN;

ALTER TABLE "usuarios"
  ADD COLUMN "uf_lotacao" VARCHAR(2),
  ADD CONSTRAINT "usuarios_uf_lotacao_check"
    CHECK ("uf_lotacao" IN ('PE', 'AL', 'SE', 'PI'));

ALTER TABLE "cadastros_pendentes"
  ADD COLUMN "uf_lotacao" VARCHAR(2),
  ADD CONSTRAINT "cadastros_pendentes_uf_lotacao_check"
    CHECK ("uf_lotacao" IN ('PE', 'AL', 'SE', 'PI'));

ALTER TABLE "portal_locais"
  DROP CONSTRAINT "portal_locais_uf",
  ADD CONSTRAINT "portal_locais_uf" CHECK ("uf" IN ('PE', 'AL', 'SE', 'PI'));

COMMIT;
