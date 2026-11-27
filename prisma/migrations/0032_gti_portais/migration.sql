BEGIN;
-- CreateEnum
CREATE TYPE "TipoPortal" AS ENUM ('LINKS_FORMULARIOS', 'PAINEIS_BI');

-- CreateEnum
CREATE TYPE "AreaPortal" AS ENUM ('OPERACIONAL', 'COMERCIAL');

-- AlterTable
ALTER TABLE "perfis" ADD COLUMN     "versao_acessos" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "portais" (
    "id" UUID NOT NULL,
    "nome" VARCHAR(100) NOT NULL,
    "descricao_curta" VARCHAR(200),
    "descricao_completa" VARCHAR(3000),
    "imagem" TEXT,
    "tipo" "TipoPortal" NOT NULL,
    "ativo" BOOLEAN NOT NULL DEFAULT false,
    "responsavel_id" UUID,
    "versao" INTEGER NOT NULL DEFAULT 1,
    "versao_acessos" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "portais_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "portal_itens" (
    "id" UUID NOT NULL,
    "portal_id" UUID NOT NULL,
    "nome" VARCHAR(100) NOT NULL,
    "url_acesso" TEXT NOT NULL,
    "descricao" VARCHAR(300),
    "url_base" TEXT,
    "horario" VARCHAR(200),
    "responsavel_id" UUID,
    "posicao" INTEGER NOT NULL,

    CONSTRAINT "portal_itens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "portal_locais" (
    "portal_id" UUID NOT NULL,
    "uf" VARCHAR(2) NOT NULL,
    "area" "AreaPortal" NOT NULL,

    CONSTRAINT "portal_locais_pkey" PRIMARY KEY ("portal_id","uf","area")
);

-- CreateTable
CREATE TABLE "portal_perfis" (
    "portal_id" UUID NOT NULL,
    "perfil_id" UUID NOT NULL,

    CONSTRAINT "portal_perfis_pkey" PRIMARY KEY ("portal_id","perfil_id")
);

-- CreateIndex
ALTER TABLE "portal_itens" ADD CONSTRAINT "portal_itens_portal_id_posicao_key" UNIQUE ("portal_id", "posicao") DEFERRABLE INITIALLY IMMEDIATE;

-- CreateIndex
CREATE INDEX "portal_locais_uf_area_portal_id_idx" ON "portal_locais"("uf", "area", "portal_id");

-- CreateIndex
CREATE INDEX "portal_perfis_perfil_id_portal_id_idx" ON "portal_perfis"("perfil_id", "portal_id");

-- AddForeignKey
ALTER TABLE "portais" ADD CONSTRAINT "portais_responsavel_id_fkey" FOREIGN KEY ("responsavel_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "portal_itens" ADD CONSTRAINT "portal_itens_portal_id_fkey" FOREIGN KEY ("portal_id") REFERENCES "portais"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "portal_itens" ADD CONSTRAINT "portal_itens_responsavel_id_fkey" FOREIGN KEY ("responsavel_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "portal_locais" ADD CONSTRAINT "portal_locais_portal_id_fkey" FOREIGN KEY ("portal_id") REFERENCES "portais"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "portal_locais" ADD CONSTRAINT "portal_locais_uf_fkey" FOREIGN KEY ("uf") REFERENCES "estados"("uf") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "portal_perfis" ADD CONSTRAINT "portal_perfis_portal_id_fkey" FOREIGN KEY ("portal_id") REFERENCES "portais"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "portal_perfis" ADD CONSTRAINT "portal_perfis_perfil_id_fkey" FOREIGN KEY ("perfil_id") REFERENCES "perfis"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE UNIQUE INDEX portais_nome_normalizado ON portais (lower(btrim(nome)));
CREATE UNIQUE INDEX portal_itens_nome_normalizado ON portal_itens (portal_id, lower(btrim(nome)));
ALTER TABLE portal_locais ADD CONSTRAINT portal_locais_uf CHECK (uf IN ('AL','SE','PE'));
ALTER TABLE portais ENABLE ROW LEVEL SECURITY;
ALTER TABLE portal_itens ENABLE ROW LEVEL SECURITY;
ALTER TABLE portal_locais ENABLE ROW LEVEL SECURITY;
ALTER TABLE portal_perfis ENABLE ROW LEVEL SECURITY;
COMMIT;
