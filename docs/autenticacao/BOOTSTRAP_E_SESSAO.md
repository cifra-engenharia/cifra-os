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
2. obter o identificador do Auth, o e-mail e os metadados confiáveis;
3. recuperar a confirmação da pendência se necessário;
4. conferir a correspondência com o e-mail e o identificador no Auth;
5. para contas vinculadas anteriormente, validar também o funcionário e o
   vínculo empregatício ativo;
6. rejeitar conflitos com registros existentes;
7. reutilizar uma conta local consistente sem duplicar registros;
8. para um novo autocadastro por e-mail, quando a concessão automática estiver
   habilitada, procurar o perfil ativo **Portais básicos**, sem permissões de
   módulos do ERP;
9. criar o usuário regular como `ATIVO` quando o perfil for atribuído ou como
   `AGUARDANDO_ACESSO` quando não houver atribuição;
10. registrar criação, vínculo e auditoria na mesma transação. Quando a nova
    conta estiver ativa e tiver o recibo da confirmação, gravar também a sessão;
11. entrar em `/portais` com a sessão registrada. Quem aguarda acesso permanece em
    `/acesso-pendente`.

A atribuição automática usa o perfil já cadastrado no GTI e só ocorre na criação
da conta. O recibo de curta duração vincula a entrada à sessão
emitida pelo Supabase na confirmação. Repetir a confirmação ou entrar novamente
não restaura um perfil revogado nem recria uma sessão encerrada. Se a conta
já estiver ativa e a inicialização da sessão falhar, o usuário pode entrar com
e-mail e senha. Em `dev`, a concessão automática está habilitada. Em
`public`, ela depende de `AUTH_CADASTRO_PORTAIS_BASICOS=true`, conforme o
[roteiro de implantação](../modulos/gti/IMPLANTACAO_PORTAIS_BASICOS.md).

Contas criadas manualmente pelo Administrador já possuem usuário local e não
possuem pendência de autocadastro. Nesse caso, o bootstrap reutiliza somente uma
conta regular com Auth, e-mail e funcionário coincidentes e vínculo ativo. Não
cria usuário sem pendência, não reativa inativos e mantém a reconciliação de
status pelos perfis ativos. Após a troca obrigatória de senha, uma conta sem
perfil permanece em `/acesso-pendente`.

`getSession()` não é usado para estabelecer a identidade.

Se o banco falhar temporariamente depois de `verifyOtp`, a sessão é preservada e
o bootstrap tenta novamente. Em cadastros por e-mail essa retomada exige uma
prova temporária emitida na confirmação, vinculada à pendência e à sessão recém-criada.
Vínculo inconsistente ou usuário local `INATIVO`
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

A reativação precisa ser uma ação administrativa explícita, autorizada por
`admin.usuarios.alterar_status`. A ADM-008 trata somente contas regulares:
com perfil ativo, o destino é `ATIVO`; sem perfil ativo, `AGUARDANDO_ACESSO`.

### Admin

A conta Admin não depende de perfis.

## 3. Revalidação de permissões

Alterações de perfil ou permissão valem na próxima requisição protegida.

O backend não deve confiar em um conjunto de permissões armazenado indefinidamente
na sessão.

## 4. Login

A DAN-41 acrescenta `CANDIDATURA_ADMIN`, com snapshot separado e destino
exclusivo `/assumir-administracao`. Não representa usuário local nem concede
permissões operacionais. A conclusão revoga snapshots do Admin anterior e da
candidatura, exigindo novo login do sucessor. Detalhes em
[Substituição do Admin](SUBSTITUICAO_ADMIN.md).

Todo login passa por uma Server Action e não cria usuário local inexistente.

Após aplicar a política de sessão, o resolver relê o usuário. Todas as decisões
seguintes usam esse registro atual: troca obrigatória, tipo, status e vínculo.
O ID local e o Auth devem continuar correspondendo à identidade que passou
pela política; divergência ou remoção bloqueia o acesso. Assim, uma redefinição
concluída entre as duas leituras impede autorização operacional pela cópia
anterior. A mesma regra preserva acesso pendente e alterações de tipo/vínculo.
Isso não cancela operações já autorizadas antes de uma mudança posterior.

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

Quando uma conta regular é inativada pela ADM-008:

- o backend passa a negar novas requisições;
- o responsável pode escolher encerrar todas as sessões do ERP;
- quando escolhida, a opção remove os snapshots de `sessaoAplicacao` na mesma
  transação do status e da auditoria;
- a sessão antiga permanece inválida após reativação, inclusive com access
  token externo renovado, porque requisições comuns não recriam o snapshot;
- novo login é necessário e segue o status vigente;
- o logout não é a única garantia de segurança.

Sem essa opção, os snapshots são preservados e continuam sujeitos à política
de expiração. O status `INATIVO` bloqueia o acesso mesmo com snapshot e token
externo existentes. Após reativação, um snapshot ainda válido pode voltar a
ser utilizado. A garantia aprovada cobre o ERP; não inclui revogação global
de tokens ou sessões no Supabase.

## 6. Alteração administrativa de e-mail

A ADM-007 exige `admin.usuarios.editar` e protege somente contas regulares.
A troca direta usa a API administrativa do Supabase Auth com `email_confirm`,
sem links de confirmação e sem alterar senha ou `app_metadata`.

Durante uma operação pendente ou uma inconsistência, `bloqueioTecnicoEmail`
nega login e requisições existentes no backend, inclusive o acesso restrito
para troca de senha. O status cadastral permanece preservado. Ao concluir,
a transação local atualiza e-mail e versão, remove todas as sessões da conta,
libera o bloqueio técnico e grava o resultado e a auditoria juntos.

Claims com o endereço anterior são rejeitadas. Mesmo com o novo endereço em um
token renovado, o `session_id` anterior não possui mais snapshot local e não
pode voltar a acessar por requisição comum. Novo login por senha cria nova
sessão e continua sujeito às demais regras de acesso. A inicialização da sessão
confere endereço e bloqueio sob lock do usuário, para impedir que um login
concorrente recrie um acesso validado antes da troca.

Essa garantia cobre a aplicação; não promete invalidação global de tokens
do Supabase. Persistência, compensação, retomada idempotente e pendência crítica
estão descritas no [contrato administrativo](../modulos/admin/README.md#alteração-administrativa-de-e-mail--decisão-aprovada-em-28092026).
