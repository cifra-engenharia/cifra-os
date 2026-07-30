# Testes de integração

## Banco

O mesmo projeto Supabase de desenvolvimento terá dois schemas:

```text
public
test
```

## Variáveis

```text
DATABASE_URL
DIRECT_URL

TEST_DATABASE_URL
TEST_DIRECT_URL
```

As URLs de teste devem usar o schema `test`.

## Regras

- testes automatizados nunca usam `public`;
- migrations devem ser aplicáveis ao schema `test`;
- cada teste cria os próprios dados;
- a suíte limpa seus dados;
- testes não dependem da ordem de execução;
- falha na suíte não pode comprometer dados manuais.

## Cobertura prioritária

- constraints;
- transações;
- auditoria;
- concorrência;
- perfis e permissões;
- bootstrap idempotente;
- transições de status;
- única conta Admin ativa;
- RLS, quando as policies forem criadas.

## Cadastro público

No schema `test`, a suíte valida:

- estrutura e constraints da migration `0003_cadastro_publico`;
- RLS habilitada sem policies;
- unicidade parcial das pendências ativas;
- regras de status, expiração e reenvio;
- HMACs e idempotência de `request_id`;
- limites por IP e CPF;
- transações, locks e auditoria;
- compensações e concorrência da pendência.

A orquestração do Supabase Auth usa mocks. Os testes não fazem chamadas reais ao
Supabase Auth.
