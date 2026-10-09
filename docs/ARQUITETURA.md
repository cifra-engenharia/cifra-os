# Arquitetura

```text
Navegador
  ↓
Next.js App Router
  ├── Server Components
  ├── Server Actions
  └── Route Handlers
          ↓
     Authorization
          ↓
       Services
          ↓
     Repositories
          ↓
        Prisma
          ↓
Supabase PostgreSQL
```

## Módulos

```text
src/
├── app/
├── core/
│   ├── auth/
│   ├── authorization/
│   ├── audit/
│   ├── database/
│   ├── errors/
│   └── reference-data/
├── modules/
│   ├── admin/
│   ├── licitacoes/
│   └── rh/
└── shared/
```

## Administração

O Admin é um tipo de usuário excepcional.

A autorização pode seguir:

```text
se usuário inativo:
    negar

se tipo ADMIN:
    permitir

caso contrário:
    resolver permissões dos perfis ativos
```

A fundação server-side está implementada em `src/modules/auth/authorization/`.
Ela reutiliza a identidade validada pelo módulo de sessão e oferece os helpers:

```text
requireAuthenticatedUser
requireAdmin
requirePermission
requirePermissionContext
hasPermission
hasAnyPermission
hasAllPermissions
requireAnyPermission
requireAllPermissions
```

Cada chamada cria um runtime da requisição e consulta os vínculos atuais no
PostgreSQL. Não existe cache persistente de autorização. O proxy permanece
responsável somente pela atualização da sessão e não carrega usuário local,
perfis ou permissões.

## Leituras privadas e cache no cliente

As views privadas que consultam dados operacionais seguem este fluxo:

```text
View cliente
  → TanStack Query
  → Route Handler GET privado
  → autenticação e autorização
  → service
  → repository
  → Prisma
```

O provider compartilhado vive no layout autenticado, de modo que a troca entre
Dashboard, Cargos, Funcionários e os módulos futuros não descarte imediatamente
o cache. Query keys incluem filtros e paginação; ao retornar para uma combinação
ainda fresca, a resposta em memória é reutilizada sem nova requisição.

Novos módulos devem manter `query keys` e `query options` em arquivo próprio,
usar um Route Handler GET autorizado e invalidar as chaves afetadas após uma
escrita bem-sucedida. A API privada usa `no-store`, pois o cache permitido é o
cache efêmero do TanStack Query, isolado na sessão visual atual. Não existe
persistência em `localStorage`, IndexedDB ou cache compartilhado.

O Dashboard já participa do mesmo provider e preserva o cache durante a
navegação, mas não cria requisição artificial enquanto não possuir métricas
reais. Dados remotos futuros do Dashboard devem seguir o mesmo padrão.

## Secrets internos

O módulo Admin armazena secrets em tabela própria com envelope AES-256-GCM,
DEK aleatória por criação e chave mestra externa versionada. Somente serviços
do servidor com acesso explícito por chave e consumidor podem gravar ou
descriptografar. Criação e auditoria protegida compartilham a transação Prisma.
Contrato e recuperação: [Secrets](modulos/admin/SECRETS.md).
Decisão: [ADR-025](adrs/ADR-025-envelope-secrets.md).

## Correlação administrativa

A escrita de auditoria administrativa passa por
`src/core/audit/admin-audit.ts`, consumido pelos repositories dentro da mesma
transação da mutação. O contrato central projeta campos permitidos, protege
secrets integralmente e gera resumos controlados. Falha de auditoria desfaz a
escrita local; efeitos no Auth exigem a compensação do fluxo responsável.
Eventos históricos permanecem legíveis sem resumo. Contrato e política de
dados em logs estão em [Auditoria](AUDITORIA.md) e na
[ADR-024](adrs/ADR-024-auditoria-administrativa.md).

Cada entrada administrativa existente gera no servidor um UUID imprevisível
antes da autorização. O contrato usa `correlationId` nas respostas de erro,
`X-Correlation-ID` nos endpoints e o mesmo valor como `requestId` na auditoria
das escritas. Um identificador recebido do cliente não é adotado. Requisições
distintas, mesmo simultâneas, recebem identificadores próprios.

Os eventos técnicos registram somente nome controlado da operação, resultado,
status HTTP quando houver e `correlationId`. Erros brutos, credenciais, tokens e
dados pessoais não entram nesses eventos. Novos fluxos administrativos devem
gerar o identificador na entrada, antes de autenticação, autorização e validação,
propagá-lo aos services e repositories que escrevem auditoria e devolvê-lo em
falhas controladas. A política completa de logging pertence à ADM-033.
