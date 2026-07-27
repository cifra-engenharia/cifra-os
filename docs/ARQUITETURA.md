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

A forma exata do helper será definida na implementação.
