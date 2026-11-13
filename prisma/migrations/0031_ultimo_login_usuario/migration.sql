-- DAN-65: apenas o último acesso operacional; legado permanece sem data.
ALTER TABLE "usuarios" ADD COLUMN "ultimo_login" TIMESTAMPTZ(6);
