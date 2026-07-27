# Contrato de app metadata

A criação do usuário no Supabase Auth deve ser seguida por uma atualização
administrativa, exclusivamente no servidor:

```ts
await supabaseAdmin.auth.admin.updateUserById(authUserId, {
  app_metadata: {
    funcionario_id: funcionarioId,
  },
});
```

O bootstrap deve:

- obter o usuário autenticado;
- ler `app_metadata.funcionario_id`;
- validar UUID;
- buscar funcionário ativo;
- comparar vínculo já existente;
- criar `usuarios` com e-mail lowercase;
- usar transação e tratamento idempotente.

Não usar `user_metadata` para autorização ou vínculo de segurança.
