# Prisma ORM 7 — proposta de configuração

> Registro histórico preservado. Modelos, propostas e estados de aplicação abaixo
> correspondem à época deste documento, não ao estado atual dos ambientes.
> Consulte o [status atual](../STATUS_DO_PROJETO.md), o schema e as migrations
> executáveis em `prisma/`. Para execução, use [Ambientes](../AMBIENTES.md).

## Alteração principal

No formato atual do Prisma ORM 7, a URL do banco fica no `prisma.config.ts`.

Exemplo conceitual:

```ts
import "dotenv/config";
import { defineConfig, env } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    url: env("DIRECT_URL"),
    shadowDatabaseUrl: env("SHADOW_DATABASE_URL"),
  },
});
```

O `schema.prisma` mantém apenas:

```prisma
datasource db {
  provider = "postgresql"
}
```

## Aplicação e CLI

A aplicação pode usar a conexão apropriada ao runtime.

A CLI de migrations deve usar uma conexão compatível com DDL e shadow database.

A definição exata será feita no scaffold, depois da confirmação da versão.

## Índices parciais

O Prisma atual possui suporte por preview feature.

A proposta deste projeto é não habilitar preview apenas para esse recurso.

Os índices parciais permanecem no SQL customizado da migration.
