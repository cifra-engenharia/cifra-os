# Cadastro, login e estados do usuário

## Autocadastro

1. informar CPF;
2. validar funcionário ativo;
3. mostrar nome mascarado;
4. informar e-mail corporativo;
5. informar senha;
6. confirmar e-mail no Supabase Auth.

## Criação local

O registro local é criado de forma idempotente na primeira requisição autenticada
após a confirmação.

Estado inicial:

```text
AGUARDANDO_ACESSO
```

## Estados

```text
AGUARDANDO_ACESSO
ATIVO
INATIVO
```

## Transições

```text
primeiro perfil ativo
→ ATIVO

remoção ou inativação de todos os perfis
→ AGUARDANDO_ACESSO
```

A transição automática não altera usuário `INATIVO`.

## Login

Todo login passa por Server Action.

A próxima requisição protegida sempre considera as permissões atuais.

## Admin

Admin não depende de perfil e pode existir histórico de contas Admin inativas.

Somente uma conta Admin pode estar ativa.
