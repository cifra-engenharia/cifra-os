# Recuperação com senha temporária

## Usuário comum

Admin ou usuário com `admin.usuarios.redefinir_senha` pode iniciar a redefinição
de outro usuário regular, com autorização no backend. A DAN-40 implementa a
ação **Redefinir senha** no detalhe administrativo do usuário.
A conta Admin permanece no fluxo exclusivo de recuperação descrito abaixo.

### Redefinição administrativa — DAN-40

O detalhe exige `admin.usuarios.visualizar`. A ação aparece somente quando o
executor tem `admin.usuarios.redefinir_senha` (ou é Admin) e o alvo é outro
regular, não inativo e sem bloqueio técnico de e-mail. A API e o serviço
autorizam a emissão pela permissão específica, sem conceder acesso à consulta.
Não permite autorredefinição nem recuperar a conta Admin por este fluxo.

`POST /api/administracao/usuarios/[id]/redefinir-senha` exige `confirmado: true`
e aceita `motivo` opcional de até 500 caracteres, após remover espaços nas
extremidades. Executor e correlação são obtidos no servidor; campos adicionais
são rejeitados. O motivo aparece somente na auditoria sanitizada de emissão,
junto da expiração, do alvo, do executor, da data e do resultado `ATIVA`.

A transação adquire `admin.transfer`, o lock de credencial e o registro do alvo,
nessa ordem, e revalida executor e condições atuais antes de emitir. A emissão
reutiliza a ADM-012 com tipo `USUARIO_COMUM`: invalidação anterior, obrigação de
troca, remoção dos snapshots de sessão e auditoria são atômicas. Falha de
persistência desfaz tudo. Status, perfis e vínculo são preservados, inclusive
`AGUARDANDO_ACESSO`, que não passa a ter acesso operacional pela redefinição.

A resposta `private, no-store` contém somente `temporaryPassword` e `expiresAt`
após a transação concluir. A interface guarda a senha apenas em memória, fora
dos caches de consulta/mutação, e a descarta ao fechar. Não há retry automático
nem envio duplicado enquanto a solicitação está pendente. Uma resposta perdida
exige nova confirmação; outra emissão invalida a temporária anterior. O detalhe
é atualizado mesmo quando não se consegue confirmar a resposta.

Não há envio de e-mail, migration ou dependência nova. A senha permanente do
Supabase continua válida até a troca; o bloqueio operacional ocorre no ERP.

Validação local em 03/11/2026: o usuário confirmou emissão, login com temporária,
troca obrigatória e exibição única no Auth do Docker. A conferência de metadados
em `dev` encontrou `USADA`, HMAC anulado, obrigação removida e nenhuma sessão
anterior à emissão. As integrações da DAN-40 usam dados próprios em `test`.
Resultados, ressalvas preexistentes e revisão independente ficam na
[issue](https://linear.app/danilown/issue/DAN-40/adm-013-redefinicao-administrativa-de-senha).

Fluxo:

```text
Responsável autorizado abre o usuário
→ clica em Redefinir senha
→ sistema gera senha temporária
→ persiste somente o HMAC da credencial e revoga as sessões da aplicação
→ mostra a senha uma única vez
→ responsável copia e repassa fora do sistema
→ usuário entra
→ backend consome a credencial e cria sessão por magic link sem envio
→ acesso restrito a /trocar-senha-obrigatoria
→ usuário cria senha definitiva
→ obrigação de troca é removida
```

## Regras da senha temporária

Na criação manual de usuário, a emissão reutiliza as mesmas regras e participa
da transação que cria usuário, perfil opcional e auditoria. A senha temporária
é preparada em memória antes da criação no Auth, mas só é exibida após a
transação local concluir. O Auth recebe uma senha interna distinta.

- validade: 30 minutos;
- um único uso bem-sucedido;
- máximo de 3 tentativas incorretas;
- nova geração invalida a anterior;
- não enviar por e-mail;
- não registrar a senha em auditoria;
- não permitir acesso operacional antes da troca;
- exibir uma única vez ao responsável.

A infraestrutura gera 20 caracteres com `randomInt` (CSPRNG), garantindo letra
maiúscula, minúscula, número e símbolo. Exclui `0`, `O`, `I`, `l` e `1`. O texto
existe somente na memória da emissão; o banco persiste HMAC-SHA-256 com a chave
exclusiva `AUTH_TEMPORARY_PASSWORD_HMAC_SECRET` (Base64 canônico de pelo menos
32 bytes). A comparação usa `timingSafeEqual`. A coluna de HMAC é anulada quando
a credencial é usada, expira ou é invalidada.

O primeiro acesso consome `ATIVA → USADA` na transação que confere validade e
tentativas. Depois, `auth.admin.generateLink` cria um magic link sem envio de
e-mail e o servidor verifica imediatamente o token com `verifyOtp`. O usuário e
as claims verificados devem corresponder ao `auth_user_id` local. Se a criação
da sessão falhar depois do consumo, a credencial continua usada e outra deve
ser emitida. A senha temporária nunca é configurada como senha do Supabase Auth.

Tentativas de entrada usam limite adicional de 10 por IP e 5 por identidade em
15 minutos. Os identificadores são persistidos somente como HMAC. As respostas
de autenticação são genéricas.

Validade e tentativas são configurações administrativas. A validade é capturada
na emissão, portanto uma alteração alcança somente novas senhas temporárias. O
limite de tentativas é consultado em cada tentativa e alterações alcançam também
as senhas temporárias ativas. Os padrões permanecem 30 minutos e 3 falhas.

## Conta Admin

Existe apenas uma conta Admin.

Usuários autorizados recebem:

```text
Perfil: Recuperação do Admin
Permissão: admin.usuarios.redefinir_senha_admin
```

O perfil permite apenas iniciar a redefinição da conta Admin.

### Recuperação exclusiva — DAN-38

`/administracao/recuperar-admin` exige um usuário regular autorizado com
`admin.usuarios.redefinir_senha_admin` na página, ação e serviço. O próprio Admin
não executa esse fluxo, apesar da autorização geral que preserva nas demais áreas.
A entrada na navegação independe de visualizar usuários ou dashboard administrativo.

O responsável confirma os efeitos antes de emitir. O servidor identifica o Admin
ativo, sem bloqueio técnico, e rejeita uma tela aberta antes de sua substituição.
Não há escolha de outro alvo nem alteração de cadastro, perfis, status ou tipo.

Em uma única transação: invalidar a temporária anterior, emitir a nova, exigir
troca, remover sessões locais e registrar auditoria, evento `ADMIN_RECUPERADO`,
aviso interno e entrega de e-mail pendente. Os avisos são registrados **na emissão**,
destinados ao próprio Admin e nunca contêm senha ou token. Após o commit, o produtor
aguarda a tentativa inicial de entrega da DAN-57; falha de envio mantém a recuperação
e segue o retry/pendência existente. Falha de persistência desfaz toda a emissão.

O UUID da solicitação permanece estável no retry, vinculado ao executor e ao alvo
no evento. Repetição informa que já foi processada, sem devolver o segredo nem
emitir outro. Se a resposta se perder, o responsável pode preparar uma nova emissão
e confirmar novamente os efeitos. A senha existe somente na resposta original e
no estado em memória da tela, sem armazenamento local ou logs.

Recuperação, substituição, emissão `ADMIN` e conclusão da troca obrigatória
adquirem `admin.transfer` antes do lock da credencial, evitando inversão com o
guard diferido do último Admin. Consumo da temporária mantém a serialização por
usuário; não altera a conta nem precisa adquirir o mutex da substituição.

Não permite:

- visualizar usuários;
- alterar perfis;
- visualizar permissões;
- acessar auditoria administrativa;
- acessar outras telas do módulo Administrador.

## Auditoria

Registrar:

- responsável;
- usuário alvo;
- tipo do alvo;
- data e hora;
- expiração;
- invalidação;
- uso bem-sucedido;
- quantidade de tentativas falhas.

Nunca registrar senha, HMAC completo, token do magic link ou conteúdo da sessão.


## Revogação de sessões

Ao gerar uma senha temporária:

- remover os snapshots das sessões existentes na aplicação;
- manter a senha permanente do Supabase Auth até a troca obrigatória;
- permitir primeiro acesso com a temporária mediante o fluxo no backend;
- restringir o acesso à troca obrigatória.

O backend rejeita sessões antigas sem snapshot local. Um login com a senha
permanente anterior também fica restrito à troca obrigatória enquanto o
sinalizador estiver ativo. A revogação global de tokens no provedor continua
uma operação separada.

Esse comportamento foi mantido explicitamente na aprovação da DAN-40 em
29/09/2026: redefinir não significa invalidar imediatamente a senha permanente
no provedor. A restrição é de acesso operacional na aplicação até a troca.

## Expiração

Quando os 30 minutos terminarem:

- a senha temporária não pode mais ser usada;
- a senha permanente do Supabase Auth não foi substituída na emissão;
- um responsável autorizado precisa gerar outra temporária.
