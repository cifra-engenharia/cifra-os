ALTER TABLE "movimentacoes_funcionarios"
  ADD COLUMN "encerramento_executor_email" VARCHAR(320),
  ADD COLUMN "encerramento_usuario_incorporado_email" VARCHAR(320);

CREATE FUNCTION "encerrar_incorporacao_de_alvo"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE format(
    'UPDATE %1$I.sessoes_aplicacao AS sessao
      SET usuario_incorporado_id = NULL, contexto_acesso = gen_random_uuid(), updated_at = CURRENT_TIMESTAMP
      WHERE sessao.usuario_incorporado_id = $1
        AND NOT EXISTS (
          SELECT 1 FROM %1$I.usuarios AS alvo
          WHERE alvo.id = $1 AND alvo.tipo_usuario = ''REGULAR''
            AND alvo.status = ''ATIVO'' AND NOT alvo.troca_senha_obrigatoria
            AND NOT alvo.bloqueio_tecnico_email
        )', TG_TABLE_SCHEMA
  ) USING OLD.id;
  RETURN NULL;
END
$$;

CREATE CONSTRAINT TRIGGER "incorporacao_alvo_alterado"
AFTER UPDATE OF tipo_usuario, status, troca_senha_obrigatoria, bloqueio_tecnico_email ON "usuarios"
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
WHEN (OLD.tipo_usuario IS DISTINCT FROM NEW.tipo_usuario
   OR OLD.status IS DISTINCT FROM NEW.status
   OR OLD.troca_senha_obrigatoria IS DISTINCT FROM NEW.troca_senha_obrigatoria
   OR OLD.bloqueio_tecnico_email IS DISTINCT FROM NEW.bloqueio_tecnico_email)
EXECUTE FUNCTION "encerrar_incorporacao_de_alvo"();

CREATE CONSTRAINT TRIGGER "incorporacao_alvo_excluido"
AFTER DELETE ON "usuarios"
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
EXECUTE FUNCTION "encerrar_incorporacao_de_alvo"();

CREATE FUNCTION "encerrar_incorporacao_sem_permissao"() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  operador_id UUID;
  perfil_id_afetado UUID;
BEGIN
  IF TG_TABLE_NAME = 'usuarios_perfis' THEN
    operador_id := OLD.usuario_id;
  ELSIF TG_TABLE_NAME = 'perfis_permissoes' THEN
    perfil_id_afetado := OLD.perfil_id;
  ELSE
    perfil_id_afetado := OLD.id;
  END IF;

  EXECUTE format(
    'UPDATE %1$I.sessoes_aplicacao AS sessao
      SET usuario_incorporado_id = NULL, contexto_acesso = gen_random_uuid(), updated_at = CURRENT_TIMESTAMP
      FROM %1$I.usuarios AS operador
      WHERE sessao.usuario_id = operador.id AND sessao.usuario_incorporado_id IS NOT NULL
        AND operador.tipo_usuario <> ''ADMIN''
        AND (sessao.usuario_id = $1 OR EXISTS (
          SELECT 1 FROM %1$I.usuarios_perfis AS vinculo
          WHERE vinculo.usuario_id = sessao.usuario_id AND vinculo.perfil_id = $2
        ))
        AND 2 <> (
          SELECT count(DISTINCT permissao.codigo)
          FROM %1$I.usuarios_perfis AS vinculo
          JOIN %1$I.perfis AS perfil ON perfil.id = vinculo.perfil_id AND perfil.ativo
          JOIN %1$I.perfis_permissoes AS vinculo_permissao ON vinculo_permissao.perfil_id = perfil.id
          JOIN %1$I.permissoes AS permissao ON permissao.id = vinculo_permissao.permissao_id
          WHERE vinculo.usuario_id = sessao.usuario_id
            AND permissao.codigo IN (''admin.usuarios.incorporar'', ''admin.usuarios.visualizar'')
        )', TG_TABLE_SCHEMA
  ) USING operador_id, perfil_id_afetado;
  RETURN NULL;
END
$$;

-- Check grants at commit so replacing a collection of links does not revoke
-- an incorporation when the effective permissions stayed the same.
CREATE CONSTRAINT TRIGGER "incorporacao_vinculo_perfil_removido"
AFTER DELETE OR UPDATE ON "usuarios_perfis"
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
EXECUTE FUNCTION "encerrar_incorporacao_sem_permissao"();

CREATE CONSTRAINT TRIGGER "incorporacao_vinculo_permissao_removido"
AFTER DELETE OR UPDATE ON "perfis_permissoes"
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
EXECUTE FUNCTION "encerrar_incorporacao_sem_permissao"();

CREATE CONSTRAINT TRIGGER "incorporacao_perfil_desativado"
AFTER UPDATE OF ativo ON "perfis"
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
WHEN (OLD.ativo AND NOT NEW.ativo)
EXECUTE FUNCTION "encerrar_incorporacao_sem_permissao"();
