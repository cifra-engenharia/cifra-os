# Padrão de módulos

```text
feature/
├── components/
├── forms/
├── hooks/
├── schemas/
├── server/
├── services/
└── tests/
```

No servidor:

```text
server/
├── feature.authorization.ts
├── feature.repository.ts
├── feature.service.ts
└── feature.spec.ts
```

Criar somente pastas realmente usadas.
