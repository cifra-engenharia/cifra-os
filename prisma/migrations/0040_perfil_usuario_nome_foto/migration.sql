-- 0040_perfil_usuario_nome_foto
-- Adiciona nome em cadastros_pendentes e nome/foto_cpf em usuarios.

ALTER TABLE "cadastros_pendentes"
  ADD COLUMN "nome" VARCHAR(200);

ALTER TABLE "usuarios"
  ADD COLUMN "nome" VARCHAR(200),
  ADD COLUMN "foto_cpf" VARCHAR(11);

ALTER TABLE "usuarios"
  ADD CONSTRAINT "usuarios_foto_cpf_chk"
  CHECK ("foto_cpf" IS NULL OR "foto_cpf" ~ '^[0-9]{11}$');
