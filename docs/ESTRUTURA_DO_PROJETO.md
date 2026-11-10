# Estrutura do projeto

```text
cifra-os/
├── src/
│   ├── app/
│   │   ├── (private)/
│   │   ├── auth/
│   │   ├── cadastro/
│   │   └── login/
│   ├── components/
│   │   ├── godui/
│   │   └── ui/
│   ├── core/
│   │   └── layout/
│   └── modules/
│       ├── admin/
│       ├── auth/
│       ├── dashboard/
│       ├── licitacoes/
│       └── rh/
├── prisma/
│   ├── schema.prisma
│   ├── migrations/
│   └── seed.ts
├── docs/
├── tests/
├── public/
├── package.json
├── package-lock.json
├── AGENTS.md
└── README.md
```

Árvore resumida dos diretórios principais; não é um inventário completo.
O grupo `(private)` reúne as rotas privadas dos módulos implementados. A
rota raiz continua validando o acesso no servidor e usa o mesmo componente de
layout enquanto permanece fora desse grupo.
