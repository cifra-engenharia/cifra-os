# Status do projeto

## Fechado

- Prisma ORM 7;
- `prisma.config.ts`;
- `prisma-client` com output explícito;
- `@prisma/adapter-pg`;
- `app_metadata.funcionario_id`;
- migrations incrementais;
- schema Prisma incorporado ao projeto;
- migrations SQL 0001, 0002 e 0003;
- seed idempotente em TypeScript;
- schema de testes `test`;
- constraints e índices parciais em SQL;
- somente um Admin ativo.
- fundação SSR do Supabase Auth;
- services, repositories, HMAC, rate limit e orquestração do cadastro público.

## Estado das migrations

```text
0001_core_admin_rh      test e public
0002_licitacoes         test e public
0003_cadastro_publico   somente test
```

O schema `public` ainda não possui a migration `0003_cadastro_publico`.

## Cadastro público

Implementado:

- camada de serviço e persistência;
- HMAC-SHA-256 e rate limit;
- pendência operacional e auditoria;
- orquestração e gateway do Supabase Auth;
- testes unitários e de integração no schema `test`.

O gateway do Supabase foi testado somente com mocks. Nenhuma chamada real ao
Supabase Auth foi executada.

Ainda não implementado:

- rota `/auth/confirm`;
- formulário público;
- Server Actions do cadastro.

## Continua pendente

- modelagem física dos alertas administrativos;
- integração real do cadastro com Supabase Auth;
- estratégia operacional da shadow database;
- criação segura da primeira conta Admin;
- faixas iniciais de vigência;
- significado de `nv_alerta`.
