# Implementação Prisma V1

Local:

```text
implementacao-prisma-v1/
```

## Conteúdo

```text
prisma/schema.prisma
prisma/migrations/0001_core_admin_rh/migration.sql
prisma/migrations/0002_licitacoes/migration.sql
prisma/seed.ts
prisma.config.ts
prisma.test.config.ts
src/core/database/prisma.ts
src/core/database/prisma-test.ts
.env.example
.nvmrc
.node-version
package.prisma.json
```

## Características

- Prisma ORM 7;
- driver adapter PostgreSQL;
- sem preview feature para partial indexes;
- SQL customizado dentro das migrations;
- seed sem conta Admin;
- seed sem dados reais;
- tabelas com RLS habilitada e sem policies amplas;
- migrations ainda não aplicadas.

## Validação necessária

```text
npm install
npx prisma validate
npx prisma generate
npx prisma migrate deploy
npx prisma db seed
```

Os comandos somente devem ser executados depois de configurar corretamente o
banco alvo.
