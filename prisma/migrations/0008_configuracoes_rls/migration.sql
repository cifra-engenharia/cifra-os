-- 0008_configuracoes_rls
-- Mantém configurações administrativas inacessíveis pela Data API.

ALTER TABLE "configuracoes" ENABLE ROW LEVEL SECURITY;
