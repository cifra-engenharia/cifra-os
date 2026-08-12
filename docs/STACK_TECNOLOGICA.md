# Stack tecnológica

| Área | Tecnologia |
|---|---|
| Runtime | Node.js 22.14.0 |
| Pacotes | npm |
| Framework | Next.js App Router |
| Linguagem | TypeScript |
| Banco | PostgreSQL no Supabase |
| ORM | Prisma |
| Migrations | Prisma Migrate |
| Auth | Supabase Auth |
| Segurança | RLS + autorização no backend |
| UI | shadcn/ui + Tailwind CSS |
| Formulários | TanStack Form |
| Validação | Zod |
| Cache cliente | TanStack Query |
| Estado de UI | Zustand |
| Tabelas | TanStack Table |
| Testes | Vitest + React Testing Library |
| E2E | Não inicialmente |
| Qualidade | ESLint + Prettier |

## Cache de leituras privadas

O TanStack Query é o padrão para requisições de leitura iniciadas pelas views
privadas. O `QueryClient` fica no layout autenticado e permanece montado durante
a navegação entre Dashboard, Cargos, Funcionários e os próximos módulos.

Configuração padrão:

```text
staleTime: 5 minutos
gcTime: 30 minutos
refetchOnWindowFocus: false
retry: 1
```

O cache é apenas de memória e não substitui autenticação nem autorização. Cada
Route Handler privado revalida o acesso no servidor e responde com
`Cache-Control: private, no-store`. Escritas continuam em Server Actions e, após
sucesso, invalidam as query keys afetadas.
