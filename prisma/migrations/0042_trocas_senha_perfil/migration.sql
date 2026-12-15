CREATE TABLE trocas_senha_perfil (
 id uuid PRIMARY KEY,
 usuario_id uuid NOT NULL REFERENCES usuarios(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 estado varchar(20) NOT NULL CHECK (estado IN ('ENVIANDO','INCERTA','CONCLUIDA','RECUSADA','SUPERADA')),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL
);
CREATE UNIQUE INDEX troca_aberta_usuario ON trocas_senha_perfil(usuario_id) WHERE estado IN ('ENVIANDO','INCERTA');
CREATE INDEX trocas_senha_perfil_usuario_id_created_at_idx ON trocas_senha_perfil(usuario_id,created_at);
ALTER TABLE trocas_senha_perfil ENABLE ROW LEVEL SECURITY;
