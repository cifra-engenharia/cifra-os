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
- serviço, repository, gateway e CLI local do bootstrap do primeiro Admin.

## Estado das migrations

```text
0001_core_admin_rh      test e public
0002_licitacoes         test e public
0003_cadastro_publico   test e public
```

Os schemas `test` e `public` estão atualizados com as migrations `0001`, `0002` e
`0003`.

A aplicação da `0003_cadastro_publico` no `public`:

- criou `cadastros_pendentes` e `tentativas_cadastro_publico`;
- habilitou RLS nas duas tabelas;
- não criou policies públicas, para `anon` ou para `authenticated`;
- iniciou as duas tabelas sem registros;
- não criou conta no Supabase Auth, usuário local nem Admin.

## Cadastro público

Implementado:

- camada de serviço e persistência;
- HMAC-SHA-256 e rate limit;
- pendência operacional e auditoria;
- orquestração e gateway do Supabase Auth;
- rota `/auth/confirm` com `verifyOtp`;
- confirmação e recuperação idempotentes;
- bootstrap do usuário local por `getClaims`;
- formulário público em duas etapas com TanStack Form;
- Server Actions para consulta de CPF e envio final;
- token opaco autenticado entre as etapas, com validade de 15 minutos;
- resolução fechada do IP de origem para o rate limit;
- página genérica `/cadastro/verifique-seu-email`;
- páginas de acesso pendente, confirmação inválida e login institucional;
- testes unitários e de integração no schema `test`.

O gateway do Supabase foi testado somente com mocks. Nenhuma chamada real ao
Supabase Auth foi executada.

Ainda não validado em ambiente real:

- fluxo completo contra o Supabase Auth;
- configuração de Site URL, Redirect URLs, SMTP e template **Confirm signup**.

## Bootstrap do primeiro Admin

Implementado, mas ainda não executado:

- comando local `npm run admin:bootstrap`;
- entrada interativa em TTY, com senha oculta e confirmação explícita;
- e-mail corporativo e senha definitiva de no mínimo 8 caracteres;
- criação Auth com e-mail confirmado, sem sessão e sem metadata de papel;
- criação local como `ADMIN` e `ATIVO`, sem funcionário e sem perfil;
- advisory transaction lock, segunda verificação e índice parcial como proteções
  contra múltiplos Admins ativos;
- criação local e auditoria na mesma transação;
- compensação da conta Auth em falha local.

O entrypoint `scripts/bootstrap-admin.ts` é operacional, local e ignorado pelo
Git. Nenhuma conta Admin real foi criada durante a implementação.

## Continua pendente

- modelagem física dos alertas administrativos;
- validação operacional do cadastro com Supabase Auth;
- estratégia operacional da shadow database;
- execução controlada do bootstrap real do primeiro Admin;
- faixas iniciais de vigência;
- significado de `nv_alerta`.
