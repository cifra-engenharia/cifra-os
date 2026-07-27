# ERP Interno CIFRA — Documentação oficial V11

Esta é a versão consolidada e autossuficiente da documentação do ERP interno da CIFRA Engenharia e Serviços.

## Fonte oficial

Use somente a V11 como referência atual.

As versões V1 a V6 devem ser tratadas como histórico e não devem ser consultadas para implementar novas funcionalidades.

## Stack aprovada

- Node.js 22.14.0;
- npm;
- Next.js com App Router;
- TypeScript;
- Supabase PostgreSQL;
- Supabase Auth;
- Prisma;
- Prisma Migrate;
- RLS;
- Tailwind CSS;
- shadcn/ui;
- TanStack Form;
- Zod;
- TanStack Query;
- Zustand;
- TanStack Table;
- Vitest;
- React Testing Library;
- ESLint;
- Prettier.

## Módulos iniciais

- Licitações;
- RH/DP;
- Administrador;
- Core.

## Ordem de leitura

1. `AGENTS.md`
2. `docs/STATUS_DO_PROJETO.md`
3. `docs/README.md`
4. documentação do módulo afetado;
5. `docs/DECISOES_PENDENTES.md`;
6. ADRs aplicáveis.


## Situação do schema

A revisão técnica identificou ajustes obrigatórios antes da primeira migration.

Consulte:

```text
docs/modelos/REVISAO_TECNICA_SCHEMA_V1.md
docs/modelos/PLANO_MIGRACOES_V1.md
docs/modelos/PLANO_SEEDS_V1.md
docs/modelos/DECISOES_BLOQUEADORAS_SCHEMA.md
```


## Implementação Prisma V1

A V11 inclui uma candidata de implementação em:

```text
implementacao-prisma-v1/
```

Ela contém schema, configuração Prisma 7, migrations incrementais, seed TypeScript
e cliente PostgreSQL com driver adapter.

Nada foi aplicado ao Supabase.
