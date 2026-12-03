ALTER TABLE "historico_pendencias_administrativas"
  ADD COLUMN "usuario_incorporado_id" UUID,
  ADD COLUMN "usuario_incorporado_email" VARCHAR(320);

ALTER TABLE "movimentacoes_funcionarios"
  ADD COLUMN "executor_email" VARCHAR(320),
  ADD COLUMN "usuario_incorporado_email" VARCHAR(320);
