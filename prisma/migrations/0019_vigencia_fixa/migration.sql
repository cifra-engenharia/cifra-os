-- Configuração substituída pelas faixas fixas de 60 e 90 dias.
-- Auditorias históricas e demais dados dos contratos são preservados.
ALTER TABLE "contratos" DROP CONSTRAINT "ck_contratos_nv_alerta";
ALTER TABLE "contratos" DROP COLUMN "nv_alerta";
DROP TABLE "faixas_vigencia";
DROP TYPE "StatusVigencia";
DROP TYPE "SemaforoVigencia";
DELETE FROM "permissoes"
WHERE "codigo" IN ('licitacoes.configuracoes_vigencia.visualizar', 'licitacoes.configuracoes_vigencia.editar');
-- Os vínculos em perfis_permissoes são removidos pela FK ON DELETE CASCADE.
