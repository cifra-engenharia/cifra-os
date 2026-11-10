# Implementação Prisma V1

> Registro histórico preservado. Modelos, propostas e estados de aplicação abaixo
> correspondem à época deste documento, não ao estado atual dos ambientes.
> Consulte o [status atual](../STATUS_DO_PROJETO.md), o schema e as migrations
> executáveis em `prisma/`. Para execução, use [Ambientes](../AMBIENTES.md).

Fonte executável:

```text
prisma/schema.prisma
prisma/migrations/
prisma/seed.ts
prisma.config.ts
prisma.test.config.ts
src/core/database/
```

## Migrations

| Migration | `test` | `public` |
|---|---|---|
| `0001_core_admin_rh` | aplicada | aplicada |
| `0002_licitacoes` | aplicada | aplicada |
| `0003_cadastro_publico` | aplicada e validada | aplicada |
| `0004_remodelagem_funcionarios` | aplicada e validada | não aplicada |
| `0005_campos_opcionais_funcionarios` | aplicada e validada | não aplicada |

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
- pessoa, vínculos empregatícios e movimentações de funcionário separados na
  migration `0004`;
- índices únicos parciais para um vínculo ativo por pessoa e uma movimentação
  atual por vínculo;
- proteção explícita contra remoção das colunas antigas quando `funcionarios`
  já contém registros.
- campos pessoais, de experiência e centro de custo opcionais consolidados na
  migration `0005`.

A aplicação da `0003` no `public` criou as duas tabelas vazias, com RLS habilitada
e sem policies públicas, e não criou conta Auth, usuário local nem Admin.
As migrations `0004` e `0005` foram aplicadas somente no schema `test`; o
`public` permanece na `0003`.

## Regra operacional

Qualquer nova aplicação deve confirmar explicitamente o banco e o schema de
destino. Testes automatizados nunca usam `public`, e `db push` não substitui
migrations.
