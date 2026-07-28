-- 0001_core_admin_rh
-- Core, autenticação local, autorização e RH mínimo.

CREATE TYPE "CategoriaCargo" AS ENUM (
  'GERENCIA',
  'DIRETORIA',
  'COORDENACAO',
  'SUPERVISAO',
  'ADMINISTRATIVO',
  'OPERACIONAL',
  'OUTRO'
);

CREATE TYPE "TipoUsuario" AS ENUM ('REGULAR', 'ADMIN');

CREATE TYPE "StatusUsuario" AS ENUM (
  'AGUARDANDO_ACESSO',
  'ATIVO',
  'INATIVO'
);

CREATE TYPE "TipoRedefinicaoSenha" AS ENUM (
  'USUARIO_COMUM',
  'ADMIN'
);

CREATE TYPE "StatusRedefinicaoSenha" AS ENUM (
  'ATIVA',
  'USADA',
  'EXPIRADA',
  'INVALIDADA'
);

CREATE TYPE "StatusImportacaoFuncionario" AS ENUM (
  'PENDENTE',
  'VALIDADA',
  'CONFIRMADA',
  'CONCLUIDA',
  'FALHOU'
);

CREATE TYPE "ResultadoLinhaImportacaoFuncionario" AS ENUM (
  'NOVO',
  'JA_CADASTRADO_ATIVO',
  'JA_CADASTRADO_INATIVO',
  'CPF_INVALIDO',
  'CPF_DUPLICADO_NO_ARQUIVO',
  'NOME_AUSENTE',
  'IMPORTADO',
  'REJEITADO'
);

CREATE TABLE "estados" (
  "id" UUID NOT NULL,
  "uf" VARCHAR(2) NOT NULL,
  "nome" VARCHAR(50) NOT NULL,
  "codigo_ibge" VARCHAR(2) NOT NULL,
  CONSTRAINT "estados_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "cargos" (
  "id" UUID NOT NULL,
  "nome" VARCHAR(150) NOT NULL,
  "categoria" "CategoriaCargo" NOT NULL,
  "ativo" BOOLEAN NOT NULL DEFAULT true,
  "versao" INTEGER NOT NULL DEFAULT 1,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "cargos_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ck_cargos_versao" CHECK ("versao" >= 1)
);

CREATE TABLE "funcionarios" (
  "id" UUID NOT NULL,
  "nome" VARCHAR(200) NOT NULL,
  "cpf" VARCHAR(11) NOT NULL,
  "cargo_id" UUID,
  "ativo" BOOLEAN NOT NULL DEFAULT true,
  "versao" INTEGER NOT NULL DEFAULT 1,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "funcionarios_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ck_funcionarios_cpf" CHECK ("cpf" ~ '^[0-9]{11}$'),
  CONSTRAINT "ck_funcionarios_versao" CHECK ("versao" >= 1)
);

CREATE TABLE "usuarios" (
  "id" UUID NOT NULL,
  "auth_user_id" UUID NOT NULL,
  "funcionario_id" UUID,
  "email" VARCHAR(320) NOT NULL,
  "tipo_usuario" "TipoUsuario" NOT NULL DEFAULT 'REGULAR',
  "status" "StatusUsuario" NOT NULL DEFAULT 'AGUARDANDO_ACESSO',
  "troca_senha_obrigatoria" BOOLEAN NOT NULL DEFAULT false,
  "versao" INTEGER NOT NULL DEFAULT 1,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "usuarios_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ck_usuarios_email_lowercase" CHECK ("email" = lower("email")),
  CONSTRAINT "ck_usuarios_tipo_funcionario" CHECK (
    ("tipo_usuario" = 'ADMIN' AND "funcionario_id" IS NULL)
    OR
    ("tipo_usuario" = 'REGULAR' AND "funcionario_id" IS NOT NULL)
  ),
  CONSTRAINT "ck_usuarios_versao" CHECK ("versao" >= 1)
);

CREATE TABLE "perfis" (
  "id" UUID NOT NULL,
  "nome" VARCHAR(100) NOT NULL,
  "descricao" VARCHAR(500),
  "ativo" BOOLEAN NOT NULL DEFAULT true,
  "versao" INTEGER NOT NULL DEFAULT 1,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "perfis_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ck_perfis_versao" CHECK ("versao" >= 1)
);

CREATE TABLE "permissoes" (
  "id" UUID NOT NULL,
  "codigo" VARCHAR(150) NOT NULL,
  "descricao" VARCHAR(500),
  CONSTRAINT "permissoes_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "usuarios_perfis" (
  "usuario_id" UUID NOT NULL,
  "perfil_id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "usuarios_perfis_pkey" PRIMARY KEY ("usuario_id", "perfil_id")
);

CREATE TABLE "perfis_permissoes" (
  "perfil_id" UUID NOT NULL,
  "permissao_id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "perfis_permissoes_pkey" PRIMARY KEY ("perfil_id", "permissao_id")
);

CREATE TABLE "redefinicoes_senha" (
  "id" UUID NOT NULL,
  "usuario_alvo_id" UUID NOT NULL,
  "criado_por_usuario_id" UUID NOT NULL,
  "tipo" "TipoRedefinicaoSenha" NOT NULL,
  "status" "StatusRedefinicaoSenha" NOT NULL DEFAULT 'ATIVA',
  "expira_em" TIMESTAMPTZ(6) NOT NULL,
  "tentativas_falhas" INTEGER NOT NULL DEFAULT 0,
  "usada_em" TIMESTAMPTZ(6),
  "invalidada_em" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "redefinicoes_senha_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ck_redefinicoes_tentativas" CHECK ("tentativas_falhas" BETWEEN 0 AND 3),
  CONSTRAINT "ck_redefinicoes_expiracao" CHECK ("expira_em" > "created_at")
);

CREATE TABLE "auditorias" (
  "id" UUID NOT NULL,
  "modulo" VARCHAR(100) NOT NULL,
  "entidade" VARCHAR(100) NOT NULL,
  "entidade_id" UUID NOT NULL,
  "acao" VARCHAR(100) NOT NULL,
  "dados_anteriores" JSONB,
  "dados_novos" JSONB,
  "campos_alterados" JSONB,
  "usuario_id" UUID,
  "request_id" VARCHAR(100),
  "versao_entidade" INTEGER,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "auditorias_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "importacoes_funcionarios" (
  "id" UUID NOT NULL,
  "nome_arquivo" VARCHAR(255) NOT NULL,
  "total_linhas" INTEGER NOT NULL,
  "total_importadas" INTEGER NOT NULL DEFAULT 0,
  "total_ja_cadastradas" INTEGER NOT NULL DEFAULT 0,
  "total_inativas_encontradas" INTEGER NOT NULL DEFAULT 0,
  "total_invalidas" INTEGER NOT NULL DEFAULT 0,
  "status" "StatusImportacaoFuncionario" NOT NULL DEFAULT 'PENDENTE',
  "usuario_id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "importacoes_funcionarios_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ck_importacoes_totais" CHECK (
    "total_linhas" >= 0
    AND "total_importadas" >= 0
    AND "total_ja_cadastradas" >= 0
    AND "total_inativas_encontradas" >= 0
    AND "total_invalidas" >= 0
  )
);

CREATE TABLE "itens_importacao_funcionarios" (
  "id" UUID NOT NULL,
  "importacao_id" UUID NOT NULL,
  "numero_linha" INTEGER NOT NULL,
  "nome_original" VARCHAR(200),
  "cpf_original" VARCHAR(50),
  "cpf_normalizado" VARCHAR(11),
  "resultado" "ResultadoLinhaImportacaoFuncionario" NOT NULL,
  "mensagem" TEXT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "itens_importacao_funcionarios_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ck_itens_importacao_numero_linha" CHECK ("numero_linha" >= 1),
  CONSTRAINT "ck_itens_importacao_cpf_normalizado" CHECK (
    "cpf_normalizado" IS NULL OR "cpf_normalizado" ~ '^[0-9]{11}$'
  )
);

CREATE UNIQUE INDEX "estados_uf_key" ON "estados"("uf");
CREATE UNIQUE INDEX "estados_codigo_ibge_key" ON "estados"("codigo_ibge");
CREATE INDEX "cargos_ativo_categoria_idx" ON "cargos"("ativo", "categoria");
CREATE UNIQUE INDEX "funcionarios_cpf_key" ON "funcionarios"("cpf");
CREATE INDEX "funcionarios_cargo_id_idx" ON "funcionarios"("cargo_id");
CREATE INDEX "funcionarios_ativo_idx" ON "funcionarios"("ativo");
CREATE UNIQUE INDEX "usuarios_auth_user_id_key" ON "usuarios"("auth_user_id");
CREATE UNIQUE INDEX "usuarios_funcionario_id_key" ON "usuarios"("funcionario_id");
CREATE UNIQUE INDEX "usuarios_email_key" ON "usuarios"("email");
CREATE INDEX "usuarios_status_idx" ON "usuarios"("status");
CREATE INDEX "usuarios_tipo_status_idx" ON "usuarios"("tipo_usuario", "status");
CREATE UNIQUE INDEX "uq_usuarios_admin_ativo"
  ON "usuarios"("tipo_usuario")
  WHERE "tipo_usuario" = 'ADMIN' AND "status" = 'ATIVO';
CREATE UNIQUE INDEX "perfis_nome_key" ON "perfis"("nome");
CREATE INDEX "perfis_ativo_idx" ON "perfis"("ativo");
CREATE UNIQUE INDEX "permissoes_codigo_key" ON "permissoes"("codigo");
CREATE INDEX "usuarios_perfis_perfil_id_idx" ON "usuarios_perfis"("perfil_id");
CREATE INDEX "perfis_permissoes_permissao_id_idx" ON "perfis_permissoes"("permissao_id");
CREATE INDEX "redefinicoes_usuario_status_idx" ON "redefinicoes_senha"("usuario_alvo_id", "status");
CREATE INDEX "redefinicoes_criado_por_idx" ON "redefinicoes_senha"("criado_por_usuario_id");
CREATE INDEX "redefinicoes_expira_em_idx" ON "redefinicoes_senha"("expira_em");
CREATE UNIQUE INDEX "uq_redefinicao_ativa_usuario"
  ON "redefinicoes_senha"("usuario_alvo_id")
  WHERE "status" = 'ATIVA';
CREATE INDEX "auditorias_entidade_idx" ON "auditorias"("modulo", "entidade", "entidade_id");
CREATE INDEX "auditorias_usuario_id_idx" ON "auditorias"("usuario_id");
CREATE INDEX "auditorias_created_at_idx" ON "auditorias"("created_at");
CREATE INDEX "importacoes_usuario_id_idx" ON "importacoes_funcionarios"("usuario_id");
CREATE INDEX "importacoes_status_created_at_idx" ON "importacoes_funcionarios"("status", "created_at");
CREATE UNIQUE INDEX "itens_importacao_linha_key"
  ON "itens_importacao_funcionarios"("importacao_id", "numero_linha");
CREATE INDEX "itens_importacao_resultado_idx"
  ON "itens_importacao_funcionarios"("resultado");

ALTER TABLE "funcionarios"
  ADD CONSTRAINT "funcionarios_cargo_id_fkey"
  FOREIGN KEY ("cargo_id") REFERENCES "cargos"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "usuarios"
  ADD CONSTRAINT "usuarios_funcionario_id_fkey"
  FOREIGN KEY ("funcionario_id") REFERENCES "funcionarios"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "usuarios_perfis"
  ADD CONSTRAINT "usuarios_perfis_usuario_id_fkey"
  FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "usuarios_perfis"
  ADD CONSTRAINT "usuarios_perfis_perfil_id_fkey"
  FOREIGN KEY ("perfil_id") REFERENCES "perfis"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "perfis_permissoes"
  ADD CONSTRAINT "perfis_permissoes_perfil_id_fkey"
  FOREIGN KEY ("perfil_id") REFERENCES "perfis"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "perfis_permissoes"
  ADD CONSTRAINT "perfis_permissoes_permissao_id_fkey"
  FOREIGN KEY ("permissao_id") REFERENCES "permissoes"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "redefinicoes_senha"
  ADD CONSTRAINT "redefinicoes_usuario_alvo_id_fkey"
  FOREIGN KEY ("usuario_alvo_id") REFERENCES "usuarios"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "redefinicoes_senha"
  ADD CONSTRAINT "redefinicoes_criado_por_usuario_id_fkey"
  FOREIGN KEY ("criado_por_usuario_id") REFERENCES "usuarios"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "auditorias"
  ADD CONSTRAINT "auditorias_usuario_id_fkey"
  FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "importacoes_funcionarios"
  ADD CONSTRAINT "importacoes_funcionarios_usuario_id_fkey"
  FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "itens_importacao_funcionarios"
  ADD CONSTRAINT "itens_importacao_importacao_id_fkey"
  FOREIGN KEY ("importacao_id") REFERENCES "importacoes_funcionarios"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "estados" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "cargos" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "funcionarios" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "usuarios" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "perfis" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "permissoes" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "usuarios_perfis" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "perfis_permissoes" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "redefinicoes_senha" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "auditorias" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "importacoes_funcionarios" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "itens_importacao_funcionarios" ENABLE ROW LEVEL SECURITY;
