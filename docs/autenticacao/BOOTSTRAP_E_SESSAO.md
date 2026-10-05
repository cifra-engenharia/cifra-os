# Bootstrap do usuário e sessão

Este documento trata do bootstrap idempotente de usuários regulares após a
confirmação do e-mail. O bootstrap excepcional do primeiro Admin foi concluído em
31/07/2026 e seu mecanismo CLI foi removido. O registro histórico está em
`BOOTSTRAP_ADMIN_INICIAL.md`.

## 1. Criação do usuário local

O usuário local não é criado antes da confirmação do e-mail. Antes dela, o fluxo
mantém uma pendência operacional em `cadastros_pendentes` e pode manter a conta
ainda não confirmada no Supabase Auth. A pendência não concede acesso e não
equivale a um registro em `usuarios`.

Na primeira requisição autenticada após a confirmação:

1. validar a identidade com `supabase.auth.getClaims()`;
2. obter `sub`, e-mail e `app_metadata.funcionario_id`;
3. procurar `usuarios.auth_user_id`;
4. se já existir, continuar normalmente;
5. recuperar idempotentemente a confirmação da pendência, se necessário;
6. detectar conflitos por `auth_user_id` e `funcionario_id`;
7. validar que o funcionário existe e está ativo;
8. criar o usuário regular com `AGUARDANDO_ACESSO`, sem perfil automático;
9. registrar criação e auditoria na mesma transação;
10. redirecionar para `/acesso-pendente`.

A operação deve ser idempotente e protegida contra concorrência.

Contas criadas manualmente pelo Administrador já possuem usuário local e não
possuem pendência de autocadastro. Nesse caso, o bootstrap reutiliza somente uma
conta regular com Auth, e-mail e funcionário coincidentes e vínculo ativo. Não
cria usuário sem pendência, não reativa inativos e mantém a reconciliação de
status pelos perfis ativos. Após a troca obrigatória de senha, uma conta sem
perfil permanece em `/acesso-pendente`.

`getSession()` não é usado para estabelecer a identidade.

Se o banco falhar temporariamente depois de `verifyOtp`, a sessão é preservada e
o bootstrap tenta novamente. Vínculo inconsistente ou usuário local `INATIVO`
encerra somente a sessão corrente e direciona para
`/auth/confirmacao-invalida`.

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

Todo login passa por uma Server Action e não cria usuário local inexistente.

```text
formulário
→ Server Action
→ signInWithPassword
→ getClaims
→ localizar usuário por auth_user_id
→ validar tipo, status e vínculo local
→ redirecionar
```

Admin `ATIVO` não depende de funcionário nem de perfil. Regular `ATIVO` acessa a
rota privada, `AGUARDANDO_ACESSO` segue para `/acesso-pendente`, e identidades
inativas, inexistentes ou conflitantes são desconectadas e bloqueadas.

O bootstrap idempotente do usuário regular continua no fluxo posterior à
confirmação e na rota de acesso pendente; ele não é usado para aceitar uma
identidade local inexistente durante o login comum.

O logout encerra somente a sessão atual e redireciona para `/login`.

### Timeout e duração máxima

No login que cria cada `session_id`, o backend captura a política administrativa
vigente e registra:

```text
início da sessão
última atividade autenticada
timeout por inatividade
duração máxima absoluta
```

As claims usadas nessa inicialização são verificadas diretamente a partir do
access token devolvido pela autenticação por senha. O fluxo não depende de o
cookie recém-emitido já estar visível em uma segunda leitura na mesma Server
Action.

O padrão aprovado é quatro horas de inatividade e oito horas de duração
absoluta. Atividade autenticada atualiza o marco de inatividade no servidor. Ao
atingir qualquer limite, o acesso é bloqueado e a sessão corrente é encerrada.

Mudanças administrativas valem para novas sessões. Sessões já registradas
preservam os valores capturados no início; revogação emergencial é uma operação
separada. Uma sessão sem snapshot local não é recriada durante uma requisição
comum: ela deve passar novamente pelo login. Assim, a renovação do access token
não reinicia a duração máxima. O navegador não é fonte de autoridade para esses
controles.

## 5. Usuário inativado

Quando o Admin inativa:

- o backend passa a negar novas requisições;
- o sistema tenta revogar todas as sessões;
- o logout não é a única garantia de segurança.
