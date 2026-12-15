ALTER TABLE usuarios ADD COLUMN exibir_foto BOOLEAN NOT NULL DEFAULT false;
UPDATE usuarios u SET exibir_foto = true FROM funcionarios f
 WHERE u.funcionario_id = f.id AND u.foto_cpf = f.cpf;
CREATE FUNCTION limpar_preferencia_foto() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 NEW.exibir_foto := false;
 NEW.versao := OLD.versao + 1;
 RETURN NEW;
END;
$$;
CREATE TRIGGER limpar_foto_vinculo BEFORE UPDATE OF funcionario_id ON usuarios
 FOR EACH ROW WHEN (OLD.funcionario_id IS DISTINCT FROM NEW.funcionario_id)
 EXECUTE FUNCTION limpar_preferencia_foto();
ALTER TABLE usuarios ADD CONSTRAINT foto_exige_vinculo CHECK (NOT exibir_foto OR funcionario_id IS NOT NULL);
