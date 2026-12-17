BEGIN;
CREATE TABLE enderecos (
 id UUID PRIMARY KEY,
 nome VARCHAR(160) NOT NULL CHECK (btrim(nome) <> ''),
 cep TEXT NOT NULL DEFAULT '',
 logradouro TEXT NOT NULL DEFAULT '',
 numero TEXT NOT NULL DEFAULT '',
 bairro TEXT NOT NULL DEFAULT '',
 complemento TEXT NOT NULL DEFAULT '',
 cidade TEXT NOT NULL DEFAULT '',
 mapa TEXT NOT NULL DEFAULT '',
 uf VARCHAR(2) REFERENCES estados(uf) ON DELETE RESTRICT ON UPDATE CASCADE,
 situacao VARCHAR(12) NOT NULL DEFAULT 'RASCUNHO' CHECK (situacao IN ('RASCUNHO','ATIVO','INATIVO')),
 origem TEXT UNIQUE,
 versao INTEGER NOT NULL DEFAULT 1,
 created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at TIMESTAMPTZ(6) NOT NULL,
 CHECK (situacao <> 'ATIVO' OR (uf IS NOT NULL AND cep ~ '^[0-9]{8}$'
  AND btrim(logradouro) <> '' AND btrim(numero) <> '' AND btrim(bairro) <> ''
  AND btrim(cidade) <> '' AND mapa LIKE 'https://%'))
);
CREATE INDEX enderecos_situacao_uf_idx ON enderecos(situacao,uf);
ALTER TABLE enderecos ENABLE ROW LEVEL SECURITY;
CREATE TABLE endereco_clientes (
 endereco_id UUID NOT NULL REFERENCES enderecos(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 cliente_id UUID NOT NULL REFERENCES clientes(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 PRIMARY KEY(endereco_id,cliente_id)
);
CREATE INDEX endereco_clientes_cliente_id_idx ON endereco_clientes(cliente_id);
ALTER TABLE endereco_clientes ENABLE ROW LEVEL SECURITY;
CREATE TABLE endereco_contratos (
 endereco_id UUID NOT NULL REFERENCES enderecos(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 contrato_id UUID NOT NULL REFERENCES contratos(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 PRIMARY KEY(endereco_id,contrato_id)
);
CREATE INDEX endereco_contratos_contrato_id_idx ON endereco_contratos(contrato_id);
ALTER TABLE endereco_contratos ENABLE ROW LEVEL SECURITY;
COMMIT;
