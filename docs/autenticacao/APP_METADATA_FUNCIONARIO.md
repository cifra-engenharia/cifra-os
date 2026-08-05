# App metadata do funcionário

## Campo

```json
{
  "funcionario_id": "UUID"
}
```

O valor fica em `app_metadata`, não em `user_metadata`.

## Fluxo

1. validar CPF e vínculo empregatício ativo;
2. criar ou renovar a pendência operacional local;
3. gerar um nonce UUID temporário;
4. criar o usuário no Supabase Auth com o nonce em
   `user_metadata.signup_nonce`;
5. comprovar que a resposta pertence à conta nova dessa tentativa;
6. usar a API administrativa no servidor;
7. preservar os metadados existentes;
8. gravar `app_metadata.funcionario_id`;
9. remover `user_metadata.signup_nonce`;
10. a rota `/auth/confirm` executar `verifyOtp`;
11. confirmar a pendência e manter a sessão nos cookies;
12. no primeiro acesso autenticado, usar `getClaims`;
13. validar novamente o vínculo empregatício ativo;
14. criar o registro local;
15. manter `AGUARDANDO_ACESSO`.

## Regras

- service/secret key somente no servidor;
- nunca confiar em um UUID vindo do navegador;
- `signup_nonce` não é fonte de autorização;
- `signup_nonce` deve ser removido depois de validar a conta nova;
- metadados preexistentes devem ser preservados;
- bootstrap idempotente;
- nunca usar `getSession()` para estabelecer a identidade;
- `auth_user_id` único;
- `funcionario_id` único em `usuarios`;
- funcionário precisa continuar com vínculo empregatício ativo;
- falha parcial precisa de compensação;
- somente conta comprovadamente nova pode ser excluída em compensações;
- conta preexistente ou ambígua nunca pode ser alterada nem excluída;
- não usar app metadata como substituto do banco local após o bootstrap.

Antes da confirmação existe uma pendência em `cadastros_pendentes`, mas ainda não
existe registro em `usuarios`.

## E-mail local

A candidata de schema inclui `usuarios.email`.

Finalidade:

- localizar a conta antes da autenticação na contagem de tentativas temporárias;
- exibir usuários no módulo Administrador;
- manter consulta administrativa sem varrer `auth.users`.

O campo deve ser sincronizado com o e-mail confirmado do Supabase Auth e salvo
sempre em lowercase.
