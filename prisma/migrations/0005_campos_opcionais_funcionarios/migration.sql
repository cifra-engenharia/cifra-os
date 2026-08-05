-- 0005_campos_opcionais_funcionarios
-- Torna opcionais os dados pessoais e de experiência confirmados após a 0004.

ALTER TABLE "funcionarios"
  ALTER COLUMN "logradouro" DROP NOT NULL,
  ALTER COLUMN "endereco" DROP NOT NULL,
  ALTER COLUMN "bairro" DROP NOT NULL,
  ALTER COLUMN "cidade" DROP NOT NULL,
  ALTER COLUMN "telefone" DROP NOT NULL,
  ALTER COLUMN "celular" DROP NOT NULL;

ALTER TABLE "vinculos_funcionarios"
  ALTER COLUMN "prazo_experiencia_dias" DROP NOT NULL,
  ALTER COLUMN "fim_prazo_experiencia" DROP NOT NULL,
  ALTER COLUMN "prorrogacao_dias" DROP NOT NULL,
  ALTER COLUMN "fim_prorrogacao" DROP NOT NULL;
