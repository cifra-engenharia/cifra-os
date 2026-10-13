BEGIN;

-- Impede gravações entre a conferência e a alteração estrutural.
LOCK TABLE "contratos" IN ACCESS EXCLUSIVE MODE;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "contratos") THEN
    RAISE EXCEPTION 'DAN-76: existem contratos; interromper e revisar a divergência sem apagar dados.';
  END IF;
END $$;

CREATE TABLE "contratos_garantias" (
  "id" UUID NOT NULL,
  "contrato_id" UUID NOT NULL,
  "posicao" INTEGER NOT NULL,
  "tp_garantia" VARCHAR(100),
  "valor_garantia" DECIMAL(18,2),
  "vig_garantia" DATE,
  CONSTRAINT "contratos_garantias_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ck_contratos_garantias_posicao" CHECK ("posicao" >= 0),
  CONSTRAINT "ck_contratos_garantias_valor" CHECK ("valor_garantia" >= 0),
  CONSTRAINT "contratos_garantias_contrato_id_fkey" FOREIGN KEY ("contrato_id")
    REFERENCES "contratos"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "contratos_garantias_contrato_id_posicao_key"
  ON "contratos_garantias"("contrato_id", "posicao");
ALTER TABLE "contratos_garantias" ENABLE ROW LEVEL SECURITY;

ALTER TABLE "contratos"
  DROP COLUMN "tp_garantia",
  DROP COLUMN "valor_garantia",
  DROP COLUMN "vig_garantia";

COMMIT;
