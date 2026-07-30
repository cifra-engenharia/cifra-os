# Implementação Prisma V1

Fonte executável:

```text
prisma/schema.prisma
prisma/migrations/
prisma/seed.ts
prisma.config.ts
prisma.test.config.ts
src/core/database/
```

O diretório `implementacao-prisma-v1/` permanece como pacote histórico de origem e
não deve substituir os arquivos incorporados à raiz.

## Migrations

| Migration | `test` | `public` |
|---|---|---|
| `0001_core_admin_rh` | aplicada | aplicada |
| `0002_licitacoes` | aplicada | aplicada |
| `0003_cadastro_publico` | aplicada e validada | aplicada |

## Características

- Prisma ORM 7;
- driver adapter PostgreSQL;
- sem preview feature para partial indexes;
- SQL customizado dentro das migrations;
- seed sem conta Admin;
- seed sem dados reais;
- tabelas com RLS habilitada e sem policies amplas;
- testes automatizados isolados no schema `test`;
- cadastro público com pendências e tentativas de rate limit na migration `0003`.

A aplicação da `0003` no `public` criou as duas tabelas vazias, com RLS habilitada
e sem policies públicas, e não criou conta Auth, usuário local nem Admin.

## Regra operacional

Qualquer nova aplicação deve confirmar explicitamente o banco e o schema de
destino. Testes automatizados nunca usam `public`, e `db push` não substitui
migrations.
