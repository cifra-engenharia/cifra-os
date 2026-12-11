-- 0039_mapa_presenca_telefone_funcional
-- Adiciona telefone funcional em usuarios e tabela de presença/localização com RLS.

ALTER TABLE "usuarios"
  ADD COLUMN "telefone_funcional" VARCHAR(20);

CREATE TYPE "StatusLocalizacaoUsuario" AS ENUM (
  'DISPONIVEL',
  'PERMISSAO_NEGADA',
  'INDISPONIVEL',
  'NAO_OBTIDA'
);

CREATE TABLE "presencas_usuarios" (
  "usuario_id" UUID NOT NULL,
  "latitude" DOUBLE PRECISION,
  "longitude" DOUBLE PRECISION,
  "precisao_metros" DOUBLE PRECISION,
  "status_localizacao" "StatusLocalizacaoUsuario" NOT NULL DEFAULT 'NAO_OBTIDA',
  "localizacao_atualizada_em" TIMESTAMPTZ(6),
  "ultima_presenca_em" TIMESTAMPTZ(6) NOT NULL,
  "offline_em" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,

  CONSTRAINT "presencas_usuarios_pkey" PRIMARY KEY ("usuario_id"),
  CONSTRAINT "presencas_usuarios_coords_par_chk" CHECK (("latitude" IS NULL) = ("longitude" IS NULL)),
  CONSTRAINT "presencas_usuarios_latitude_chk" CHECK ("latitude" IS NULL OR ("latitude" >= -90 AND "latitude" <= 90)),
  CONSTRAINT "presencas_usuarios_longitude_chk" CHECK ("longitude" IS NULL OR ("longitude" >= -180 AND "longitude" <= 180)),
  CONSTRAINT "presencas_usuarios_precisao_chk" CHECK ("precisao_metros" IS NULL OR "precisao_metros" >= 0)
);

CREATE INDEX "presencas_usuarios_ultima_presenca_em_idx"
  ON "presencas_usuarios"("ultima_presenca_em");

ALTER TABLE "presencas_usuarios"
  ADD CONSTRAINT "presencas_usuarios_usuario_id_fkey"
  FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "presencas_usuarios" ENABLE ROW LEVEL SECURITY;
