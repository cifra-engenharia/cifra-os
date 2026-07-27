-- PROPOSTA PARA REVISÃO.
-- NÃO EXECUTAR.

-- Contratos
ALTER TABLE contratos
  ADD CONSTRAINT ck_contratos_codigo_nao_vazio
  CHECK (length(trim(codigo)) > 0);

ALTER TABLE contratos
  ADD CONSTRAINT ck_contratos_codigo_lowercase
  CHECK (codigo = lower(codigo));

ALTER TABLE contratos
  ADD CONSTRAINT ck_contratos_codigo_sem_espaco
  CHECK (codigo !~ '\s');

ALTER TABLE contratos
  ADD CONSTRAINT ck_contratos_datas
  CHECK (
    dt_inicio_cont <= dt_enc_exec
    AND dt_enc_exec <= dt_enc_vig_cont
  );

ALTER TABLE contratos
  ADD CONSTRAINT ck_contratos_nv_alerta
  CHECK (nv_alerta IS NULL OR nv_alerta BETWEEN 1 AND 5);

CREATE UNIQUE INDEX uq_contratos_codigo_ativo
  ON contratos (codigo)
  WHERE ativo = true;

-- Funcionários
ALTER TABLE funcionarios
  ADD CONSTRAINT ck_funcionarios_cpf
  CHECK (cpf ~ '^[0-9]{11}$');

-- Usuários
ALTER TABLE usuarios
  ADD CONSTRAINT ck_usuarios_tipo_funcionario
  CHECK (
    (tipo_usuario = 'ADMIN')
    OR
    (tipo_usuario = 'REGULAR' AND funcionario_id IS NOT NULL)
  );

CREATE UNIQUE INDEX uq_usuarios_admin_ativo
  ON usuarios (tipo_usuario)
  WHERE tipo_usuario = 'ADMIN' AND status = 'ATIVO';

-- Redefinições
ALTER TABLE redefinicoes_senha
  ADD CONSTRAINT ck_redefinicoes_tentativas
  CHECK (tentativas_falhas BETWEEN 0 AND 3);

ALTER TABLE redefinicoes_senha
  ADD CONSTRAINT ck_redefinicoes_expiracao
  CHECK (expira_em > created_at);

CREATE UNIQUE INDEX uq_redefinicao_ativa_usuario
  ON redefinicoes_senha (usuario_alvo_id)
  WHERE status = 'ATIVA';

-- Faixas
ALTER TABLE faixas_vigencia
  ADD CONSTRAINT ck_faixas_dias_min
  CHECK (dias_min >= 0);

ALTER TABLE faixas_vigencia
  ADD CONSTRAINT ck_faixas_intervalo
  CHECK (dias_max IS NULL OR dias_min <= dias_max);

ALTER TABLE faixas_vigencia
  ADD CONSTRAINT ck_faixas_status_configuravel
  CHECK (status_vigencia IN ('REGULAR', 'A_VENCER'));

CREATE UNIQUE INDEX uq_faixas_ordem_ativa
  ON faixas_vigencia (ordem)
  WHERE ativo = true;

-- A exclusão de sobreposição ainda precisa ser escolhida:
-- exclusion constraint com btree_gist ou trigger transacional.

-- Versões
ALTER TABLE clientes
  ADD CONSTRAINT ck_clientes_versao CHECK (versao >= 1);

ALTER TABLE contratos
  ADD CONSTRAINT ck_contratos_versao CHECK (versao >= 1);

ALTER TABLE cargos
  ADD CONSTRAINT ck_cargos_versao CHECK (versao >= 1);

ALTER TABLE funcionarios
  ADD CONSTRAINT ck_funcionarios_versao CHECK (versao >= 1);

ALTER TABLE usuarios
  ADD CONSTRAINT ck_usuarios_versao CHECK (versao >= 1);

ALTER TABLE perfis
  ADD CONSTRAINT ck_perfis_versao CHECK (versao >= 1);

ALTER TABLE faixas_vigencia
  ADD CONSTRAINT ck_faixas_versao CHECK (versao >= 1);
