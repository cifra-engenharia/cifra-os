ALTER TABLE "cadastros_pendentes"
  ALTER COLUMN "funcionario_id" DROP NOT NULL;

ALTER TABLE "usuarios"
  DROP CONSTRAINT "ck_usuarios_tipo_funcionario",
  ADD CONSTRAINT "ck_usuarios_tipo_funcionario"
    CHECK ("tipo_usuario" <> 'ADMIN' OR "funcionario_id" IS NULL);
