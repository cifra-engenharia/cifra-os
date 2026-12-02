ALTER TABLE "sessoes_aplicacao"
  ADD COLUMN "usuario_incorporado_id" UUID,
  ADD COLUMN "contexto_acesso" UUID;

ALTER TABLE "auditorias"
  ADD COLUMN "usuario_incorporado_id" UUID,
  ADD COLUMN "usuario_incorporado_email" VARCHAR(320);

INSERT INTO "permissoes" ("id", "codigo", "descricao")
VALUES (gen_random_uuid(), 'admin.usuarios.incorporar', 'Incorporar usuários na listagem de usuários.')
ON CONFLICT ("codigo") DO NOTHING;
