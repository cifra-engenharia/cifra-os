# App metadata do funcionário

## Campo

```json
{
  "funcionario_id": "UUID"
}
```

O valor fica em `app_metadata`, não em `user_metadata`.

## Fluxo

1. validar CPF e funcionário ativo;
2. criar o usuário no Supabase Auth;
3. usar API administrativa no servidor;
4. gravar `app_metadata.funcionario_id`;
5. enviar/aguardar confirmação do e-mail;
6. no primeiro login, ler o usuário autenticado;
7. validar novamente o funcionário;
8. criar o registro local;
9. manter `AGUARDANDO_ACESSO`.

## Regras

- service/secret key somente no servidor;
- nunca confiar em um UUID vindo do navegador;
- bootstrap idempotente;
- `auth_user_id` único;
- `funcionario_id` único em `usuarios`;
- funcionário precisa continuar ativo;
- falha parcial precisa de compensação;
- não usar app metadata como substituto do banco local após o bootstrap.

## E-mail local

A candidata de schema inclui `usuarios.email`.

Finalidade:

- localizar a conta antes da autenticação na contagem de tentativas temporárias;
- exibir usuários no módulo Administrador;
- manter consulta administrativa sem varrer `auth.users`.

O campo deve ser sincronizado com o e-mail confirmado do Supabase Auth e salvo
sempre em lowercase.
