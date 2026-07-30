# Bootstrap do usuário e sessão

## 1. Criação do usuário local

O usuário local não é criado antes da confirmação do e-mail. Antes dela, o fluxo
mantém uma pendência operacional em `cadastros_pendentes` e pode manter a conta
ainda não confirmada no Supabase Auth. A pendência não concede acesso e não
equivale a um registro em `usuarios`.

Na primeira requisição autenticada após a confirmação:

1. validar a sessão no Supabase Auth;
2. obter `auth_user_id`;
3. procurar `usuarios.auth_user_id`;
4. se já existir, continuar normalmente;
5. se não existir, executar o bootstrap;
6. localizar o funcionário associado ao cadastro;
7. validar que o funcionário existe e está ativo;
8. criar o usuário com `AGUARDANDO_ACESSO`;
9. redirecionar para `/acesso-pendente`.

A operação deve ser idempotente e protegida contra concorrência.

## 2. Transições de status

### Primeiro perfil ativo

```text
AGUARDANDO_ACESSO
→ atribuição do primeiro perfil ativo
→ ATIVO
```

### Remoção de todos os perfis ativos

```text
ATIVO
→ nenhum perfil ativo restante
→ AGUARDANDO_ACESSO
```

### Usuário inativo

```text
INATIVO
```

Não muda automaticamente por atribuição de perfil.

A reativação precisa ser uma ação explícita do Admin.

### Admin

A conta Admin não depende de perfis.

## 3. Revalidação de permissões

Alterações de perfil ou permissão valem na próxima requisição protegida.

O backend não deve confiar em um conjunto de permissões armazenado indefinidamente
na sessão.

## 4. Login

Todo login passa por uma Server Action.

```text
formulário
→ Server Action
→ Supabase Auth
→ bootstrap local
→ validar status
→ validar troca obrigatória
→ resolver permissões
→ redirecionar
```

## 5. Usuário inativado

Quando o Admin inativa:

- o backend passa a negar novas requisições;
- o sistema tenta revogar todas as sessões;
- o logout não é a única garantia de segurança.
