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
│       ├── auth/
│       └── dashboard/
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

O grupo `(private)` fornece o layout reutilizável para futuras rotas privadas. A
rota raiz continua validando o acesso no servidor e usa o mesmo componente de
layout enquanto permanece fora desse grupo.
