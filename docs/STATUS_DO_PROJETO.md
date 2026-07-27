# Status do projeto

## Fechado

- Prisma ORM 7;
- `prisma.config.ts`;
- `prisma-client` com output explícito;
- `@prisma/adapter-pg`;
- `app_metadata.funcionario_id`;
- migrations incrementais;
- schema final candidato;
- migrations SQL 0001 e 0002;
- seed idempotente em TypeScript;
- schema de testes `test`;
- constraints e índices parciais em SQL;
- somente um Admin ativo.

## Gerado, mas não aplicado

```text
implementacao-prisma-v1/
```

O pacote ainda precisa ser inserido no scaffold Next.js e validado com:

- variáveis reais;
- banco de desenvolvimento;
- shadow database separado;
- `prisma validate`;
- aplicação em ambiente descartável;
- testes de integração.

## Continua pendente

- modelagem física dos alertas administrativos;
- implementação do Auth;
- estratégia operacional da shadow database;
- criação segura da primeira conta Admin;
- faixas iniciais de vigência;
- significado de `nv_alerta`.
