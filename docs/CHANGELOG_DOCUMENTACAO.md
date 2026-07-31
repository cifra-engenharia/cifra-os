# Changelog

## Login, logout e rotas privadas

- formulário de login por Server Action registrado como implementado;
- autenticação por `signInWithPassword` e validação por `getClaims()` registradas;
- redirecionamentos de Admin ativo, regular ativo, acesso pendente e bloqueios
  documentados;
- independência do Admin em relação a funcionário e perfil confirmada;
- rota `/` registrada como privada e lista de rotas públicas consolidada;
- proxy mantido somente para atualização da sessão, sem Prisma ou permissões;
- logout da sessão atual documentado;
- dashboard, layout autenticado e botão visual de logout mantidos pendentes.

## Bootstrap do primeiro Admin

- primeiro Admin registrado como criado em 31/07/2026;
- ausência de credenciais, e-mail e Auth ID na documentação confirmada;
- comando npm, entrypoint local e módulos exclusivos registrados como removidos;
- mecanismo CLI registrado como encerrado e não reutilizável;
- novas contas e operações administrativas direcionadas para dentro do sistema;
- dashboard e layout autenticado definidos como próximo marco;
- dependência do autocadastro em relação à futura base de funcionários mantida.

## Identidade e tema visual

- nome institucional consolidado como `CIFRA OS`;
- modo claro definido como padrão;
- modo escuro deixou de seguir automaticamente o sistema operacional;
- ativação futura do modo escuro vinculada ao botão da sidebar, por meio da
  classe `.dark`.

## Atualização do cadastro público

- cadastro público em duas etapas detalhado;
- pendência operacional local de 24 horas oficializada;
- rate limit por IP e CPF com HMAC-SHA-256 oficializado;
- regras de `request_id`, locks e concorrência documentadas;
- vínculo por `app_metadata.funcionario_id` mantido como fonte confiável;
- nonce temporário em `user_metadata.signup_nonce` documentado;
- compensações e auditoria do fluxo consolidadas;
- migration `0003_cadastro_publico` aplicada nos schemas `test` e `public`;
- tabelas de cadastro público iniciadas vazias, com RLS habilitada e sem policies
  públicas;
- aplicação da migration sem criação de conta Auth, usuário local ou Admin;
- estado atual de services, repositories e orquestração registrado;
- rota `/auth/confirm`, recuperação idempotente e bootstrap registrados;
- sessão mantida após `verifyOtp` em sucesso ou falha temporária do banco;
- inconsistências de vínculo e usuário `INATIVO` registradas como falhas fechadas;
- páginas de acesso pendente, confirmação inválida e login institucional
  registradas;
- template manual **Confirm signup** registrado como pendente de configuração;
- afirmação antiga de que o cadastro pré-confirmação existia somente no Supabase
  Auth corrigida.
- formulário público em duas etapas e Server Actions registrados como
  implementados;
- token opaco AES-256-GCM de 15 minutos entre as etapas documentado;
- segredo exclusivo `AUTH_REGISTRATION_STEP_SECRET` e revalidação final
  documentados;
- ordem de resolução do IP e requisito de confiança no proxy registrados;
- página `/cadastro/verifique-seu-email` registrada;
- configuração manual de Site URL, Redirect URLs, SMTP e template **Confirm
  signup** mantida como pendência;
- fluxo continua sem criação automática de usuário local ou perfil.

## V11

- Prisma ORM 7 confirmado;
- vínculo por `app_metadata.funcionario_id` confirmado;
- migrations incrementais confirmadas;
- candidata de schema executável criada;
- `prisma.config.ts` criado;
- `prisma.test.config.ts` criado;
- driver adapter PostgreSQL configurado;
- migrations 0001 e 0002 criadas;
- importações de funcionários incluídas;
- e-mail local sincronizado incluído em `usuarios`;
- constraints e índices parciais incorporados;
- RLS habilitada sem policies amplas;
- seed TypeScript idempotente criado;
- conta Admin excluída do seed;
- migration de alertas administrativos mantida pendente, sem numeração reservada;
- constraint de sobreposição implementada com `int4range`;
- validação estática concluída com sucesso;
- nenhuma conexão externa ou migration foi executada.
