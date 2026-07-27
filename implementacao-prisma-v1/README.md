# ERP CIFRA — Candidata de implementação Prisma V1

Este pacote foi preparado para ser copiado para o futuro scaffold Next.js.

## Decisões incorporadas

- Node.js 22.14.0;
- npm;
- Prisma ORM 7;
- PostgreSQL/Supabase;
- `@prisma/adapter-pg`;
- migrations incrementais;
- schema `test` para integração;
- SQL customizado para índices parciais e constraints;
- seed idempotente;
- sem criação automática da conta Admin.

## Estado

Nenhum comando foi executado contra o Supabase.

## Instalação proposta

```bash
npm install @prisma/client@^7 @prisma/adapter-pg@^7 pg dotenv
npm install -D prisma@^7 tsx typescript @types/node @types/pg
```

## Validação local do projeto

```bash
npx prisma validate
npx prisma generate
```

## Aplicação em desenvolvimento

Somente após configurar o banco e revisar o checklist:

```bash
npx prisma migrate deploy
npx prisma db seed
```

## Testes

```bash
npx prisma migrate deploy --config prisma.test.config.ts
```

A suíte automatizada deve usar `TEST_DATABASE_URL` e o schema `test`.

## Shadow database

`SHADOW_DATABASE_URL` deve apontar para um banco separado.

Nunca use a mesma URL do banco de desenvolvimento.
