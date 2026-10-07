-- Additive envelope storage; master keys and plaintext never enter this table.
CREATE TABLE "secrets" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "chave" VARCHAR(150) NOT NULL,
  "format_version" INTEGER NOT NULL,
  "key_version" VARCHAR(64) NOT NULL,
  "ciphertext" BYTEA NOT NULL,
  "nonce" BYTEA NOT NULL,
  "auth_tag" BYTEA NOT NULL,
  "wrapped_dek" BYTEA NOT NULL,
  "dek_nonce" BYTEA NOT NULL,
  "dek_auth_tag" BYTEA NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "secrets_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "secrets_chave_key" UNIQUE ("chave"),
  CONSTRAINT "ck_secrets_chave" CHECK ("chave" ~ '^[a-z][a-z0-9_.-]*$'),
  CONSTRAINT "ck_secrets_format_version" CHECK ("format_version" > 0),
  CONSTRAINT "ck_secrets_key_version" CHECK ("key_version" ~ '^[A-Za-z0-9_-]{1,64}$'),
  CONSTRAINT "ck_secrets_ciphertext" CHECK (octet_length("ciphertext") <= 65536),
  CONSTRAINT "ck_secrets_nonce" CHECK (octet_length("nonce") = 12),
  CONSTRAINT "ck_secrets_auth_tag" CHECK (octet_length("auth_tag") = 16),
  CONSTRAINT "ck_secrets_wrapped_dek" CHECK (octet_length("wrapped_dek") = 32),
  CONSTRAINT "ck_secrets_dek_nonce" CHECK (octet_length("dek_nonce") = 12),
  CONSTRAINT "ck_secrets_dek_auth_tag" CHECK (octet_length("dek_auth_tag") = 16)
);

-- No direct Data API access is approved. Server authorization remains required.
ALTER TABLE "secrets" ENABLE ROW LEVEL SECURITY;
