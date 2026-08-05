# CIFRA OS — Documentação oficial V11

Esta é a versão consolidada e autossuficiente da documentação do CIFRA OS,
sistema interno da CIFRA Engenharia e Serviços.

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


## Situação do schema e migrations

O schema executável está em `prisma/schema.prisma`. As migrations `0001`, `0002`
e `0003_cadastro_publico` foram aplicadas nos schemas `test` e `public`.

A `0003` criou `cadastros_pendentes` e `tentativas_cadastro_publico` vazias, com
RLS habilitada e sem policies públicas. Nenhuma conta Auth, usuário local ou Admin
foi criada pela migration.

Consulte o estado atual em:

```text
docs/STATUS_DO_PROJETO.md
docs/modelos/PLANO_MIGRACOES_V1.md
docs/modelos/PLANO_SEEDS_V1.md
```


## Implementação Prisma V1

A implementação foi incorporada à raiz do projeto. O diretório:

```text
implementacao-prisma-v1/
```

permanece somente como pacote histórico de origem e não é a fonte executável.

O cadastro público já possui persistência, services, rate limit, orquestração,
rota de confirmação, recuperação idempotente, bootstrap local e páginas
institucionais. O formulário em duas etapas, as Server Actions, o vínculo opaco
entre etapas e a página de orientação após o envio também estão implementados. A
integração do gateway do Supabase Auth foi testada apenas com mocks; a configuração
manual e a validação real de Site URL, Redirect URLs, SMTP e template de
confirmação continuam pendentes.

O primeiro Admin foi criado com sucesso em 31/07/2026. O mecanismo CLI temporário
foi encerrado e removido. Nenhuma credencial, e-mail ou Auth ID é documentado;
novas contas e operações administrativas deverão ocorrer exclusivamente por
dentro do sistema.

O login e o logout estão implementados por Server Actions. A identidade é
validada com `getClaims()`, o usuário local é conferido por `auth_user_id`, e a
rota `/` está protegida no servidor. Admin ativo acessa sem depender de
funcionário ou perfil; regular ativo exige vínculo consistente; acesso pendente
segue para `/acesso-pendente`.

A fundação server-side de autorização também está implementada. Admin ativo
possui acesso total; usuários regulares recebem a união deduplicada das
permissões de seus perfis ativos. Os helpers consultam o estado atual na próxima
requisição, sem cache persistente e sem carregar permissões no proxy.

O primeiro recorte funcional de RH/DP está implementado em `/rh-dp/cargos`, com
listagem, filtros, paginação, criação, edição, inativação, reativação, autorização
por `rh.cargos.*` e auditoria transacional. Funcionários, importação e exportação
continuam pendentes.

O layout autenticado e o dashboard inicial estão implementados. A interface usa
sidebar fixa no desktop, drawer no mobile, topbar e conteúdo com rolagem
independente. Cargos está disponível dentro de RH/DP; os demais módulos futuros
aparecem como `Em breve`. Métricas, gráficos, busca e notificações reais não
foram antecipados.
