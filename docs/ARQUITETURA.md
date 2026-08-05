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
