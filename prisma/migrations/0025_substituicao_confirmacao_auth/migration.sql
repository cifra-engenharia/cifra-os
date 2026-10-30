ALTER TABLE "substituicoes_admin"
  ADD COLUMN "senha_tentativa_id" UUID,
  ADD COLUMN "senha_incerta" BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE "substituicoes_admin" ADD CONSTRAINT "ck_substituicao_senha_incerta"
  CHECK (NOT "senha_incerta" OR "senha_tentativa_id" IS NOT NULL);

CREATE OR REPLACE FUNCTION "preservar_admin_ativo"() RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE quantidade BIGINT;
BEGIN
  -- Ordinary password/session/version writes keep the Admin and must not
  -- reverse the transfer service's mutex -> user-row lock order.
  IF TG_OP = 'UPDATE' AND NEW."tipo_usuario" = 'ADMIN' AND NEW."status" = 'ATIVO' THEN
    RETURN NULL;
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('admin.transfer', 0));
  -- Bind to the table that fired the trigger, regardless of search_path.
  EXECUTE format('SELECT count(*) FROM %I.usuarios WHERE tipo_usuario = ''ADMIN'' AND status = ''ATIVO''', TG_TABLE_SCHEMA) INTO quantidade;
  IF quantidade <> 1 THEN
    RAISE EXCEPTION 'A operação deve preservar exatamente um Admin ativo.' USING ERRCODE = '23514', CONSTRAINT = 'ck_usuarios_preservar_admin_ativo';
  END IF;
  RETURN NULL;
END;
$$;
