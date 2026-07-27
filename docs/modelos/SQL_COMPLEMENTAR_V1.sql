-- DRAFT. NÃO EXECUTAR SEM REVISÃO FINAL.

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

ALTER TABLE faixas_vigencia
  ADD CONSTRAINT ck_faixas_vigencia_intervalo
  CHECK (dias_max IS NULL OR dias_min <= dias_max);

-- Permite histórico de Admins inativos, mas apenas um Admin ATIVO.
CREATE UNIQUE INDEX uq_usuarios_admin_ativo
  ON usuarios (tipo_usuario)
  WHERE tipo_usuario = 'ADMIN' AND status = 'ATIVO';

-- A constraint de não sobreposição das faixas ainda está pendente.
-- As policies RLS ainda estão pendentes.
