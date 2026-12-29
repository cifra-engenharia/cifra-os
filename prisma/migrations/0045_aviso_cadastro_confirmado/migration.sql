BEGIN;
ALTER TABLE "eventos_notificacao"
  DROP CONSTRAINT "ck_eventos_notificacao_tipo",
  ADD CONSTRAINT "ck_eventos_notificacao_tipo" CHECK (
    ("tipo" = 'ADMIN_RECUPERADO' AND "pendencia_id" IS NULL AND "situacao_configuracao" = 'COMPLETA') OR
    ("tipo" = 'VINCULO_ENCERRADO_USUARIO_ATIVO' AND "pendencia_id" IS NOT NULL AND "situacao_configuracao" IN ('COMPLETA', 'SEM_DESTINATARIOS_EMAIL')) OR
    ("tipo" = 'CADASTRO_CONFIRMADO' AND "pendencia_id" IS NULL AND "situacao_configuracao" IN ('COMPLETA', 'SEM_DESTINATARIOS_EMAIL', 'EMAIL_PARCIAL'))
  );

CREATE UNIQUE INDEX "uq_cadastro_confirmado_por_usuario"
  ON "eventos_notificacao" ("alvo_id") WHERE "tipo" = 'CADASTRO_CONFIRMADO';
COMMIT;
