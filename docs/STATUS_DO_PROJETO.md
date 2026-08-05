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
- primeiro Admin criado com sucesso em 31/07/2026 e mecanismo CLI encerrado.
- login e logout por Server Actions;
- validação de sessão por `getClaims` e usuário local;
- proteção da rota `/` e base reutilizável para futuras rotas privadas.
- layout autenticado responsivo com sidebar, topbar e drawer móvel;
- dashboard inicial com estados vazios e sem métricas fictícias;
- logout conectado ao layout privado.
- fundação server-side de autorização com helpers reutilizáveis;
- acesso total do Admin ativo e resolução aditiva das permissões de perfis
  ativos;
- autorização consultada a cada requisição, sem cache persistente e fora do
  proxy.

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
- páginas de acesso pendente, confirmação inválida e login funcional;
- testes unitários e de integração no schema `test`.

O gateway do Supabase foi testado somente com mocks. Nenhuma chamada real ao
Supabase Auth foi executada.

Ainda não validado em ambiente real:

- fluxo completo contra o Supabase Auth;
- configuração de Site URL, Redirect URLs, SMTP e template **Confirm signup**.

## Bootstrap do primeiro Admin

Concluído em 31/07/2026:

- o primeiro Admin já existe no Supabase Auth e na tabela local `usuarios`;
- nenhuma credencial, e-mail ou Auth ID é documentado;
- o comando npm, o entrypoint local e os módulos exclusivos foram removidos;
- o mecanismo CLI não deve ser utilizado novamente;
- novas contas e operações administrativas serão realizadas exclusivamente por
  dentro do sistema.

O dashboard e o layout autenticado foram implementados. O teste real do
autocadastro público continua dependendo da futura base de funcionários ativos
com CPF do módulo RH/DP.

## Autorização server-side

Implementado:

- carregamento do usuário pela infraestrutura de sessão existente;
- `requireAuthenticatedUser`, `requireAdmin`, `requirePermission` e
  `hasPermission`;
- verificações de qualquer permissão e de todas as permissões;
- união e deduplicação das permissões de múltiplos perfis ativos;
- bloqueio de perfis inativos, usuários sem acesso e permissões ausentes;
- erros controlados sem exposição de dados internos;
- testes unitários e de integração no schema `test`;
- ausência de chamadas reais ao Supabase nos testes.

O próximo marco funcional é o módulo RH/DP. Suas rotas e services deverão usar
esta fundação com as permissões específicas do catálogo.

## Continua pendente

- modelagem física dos alertas administrativos;
- validação operacional do cadastro com Supabase Auth;
- estratégia operacional da shadow database;
- métricas e atalhos reais, após a ativação dos módulos correspondentes;
- faixas iniciais de vigência;
- significado de `nv_alerta`.
