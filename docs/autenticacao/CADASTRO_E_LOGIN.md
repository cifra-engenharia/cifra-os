# Cadastro público, login e estados do usuário

Este documento é a fonte oficial das regras funcionais e de segurança do cadastro
público. Os detalhes do vínculo confiável com o funcionário estão em
`APP_METADATA_FUNCIONARIO.md`, e o bootstrap após a confirmação está em
`BOOTSTRAP_E_SESSAO.md`.

## 1. Cadastro público em duas etapas

### Etapa 1 — Consulta de CPF

1. o visitante informa o CPF;
2. a Server Action valida e normaliza a entrada;
3. o backend extrai o IP da requisição e gera um `request_id` UUID;
4. o rate limit da consulta é aplicado;
5. o service consulta uma pessoa com vínculo empregatício ativo e sem usuário local;
6. em caso permitido, a interface exibe somente o nome mascarado e recebe um
   vínculo temporário opaco.

O formato da máscara preserva o primeiro nome e reduz os sobrenomes a iniciais:

```text
Danilo Souza Brun
→ Danilo S. B.
```

### Etapa 2 — Credenciais

O visitante informa:

- e-mail corporativo;
- senha;
- confirmação da senha.

O e-mail deve estar em lowercase e pertencer exclusivamente ao domínio:

```text
@cifraengenharia.com.br
```

A senha deve atender à política administrativa vigente, cujo padrão exige no
mínimo oito caracteres e somente comprimento. A política pode exigir conjuntos
adicionais de caracteres. A confirmação deve coincidir, e a validação definitiva
ocorre no service antes da chamada ao Supabase Auth.

A interface está disponível em:

```text
/cadastro
```

O formulário usa TanStack Form no Client Component. As duas etapas chamam Server
Actions, mas toda regra de negócio continua nos services.

## 2. Regras de acesso

- somente pessoas com vínculo empregatício ativo podem iniciar o cadastro;
- pessoa sem vínculo ou somente com vínculos encerrados não é elegível;
- funcionário que já possua qualquer usuário local vinculado não pode se cadastrar
  novamente, independentemente do status desse usuário;
- falhas públicas usam mensagem genérica e não revelam se o CPF existe, está
  sem vínculo ativo, já possui usuário ou está relacionado a outra pendência;
- o e-mail precisa ser confirmado no Supabase Auth;
- nenhum perfil é atribuído automaticamente;
- nenhum registro em `usuarios` é criado antes da confirmação do e-mail;
- o usuário local é criado de forma idempotente somente na primeira requisição
  autenticada após a confirmação.

Antes da confirmação, existem:

- a conta no Supabase Auth, quando o `signUp` for concluído;
- uma pendência operacional local em `cadastros_pendentes`.

A pendência local não concede acesso ao ERP e não equivale a um usuário local.

## 3. Pendência operacional

Cada tentativa de cadastro mantém um histórico local com:

```text
PENDENTE
CONFIRMADO
EXPIRADO
FALHA
```

Regras:

- uma pendência nasce com validade de 24 horas;
- a expiração ocorre sob demanda, quando uma operação encontra
  `expira_em <= agora`;
- não há exclusão automática de pendências;
- pode existir somente uma pendência `PENDENTE` por funcionário;
- pode existir somente uma pendência `PENDENTE` por e-mail;
- o mesmo CPF com o mesmo e-mail renova a validade e pode reenviar a confirmação;
- o mesmo CPF com outro e-mail é bloqueado com resposta genérica;
- pendências terminalizadas permanecem no histórico;
- o envio inicial da confirmação não conta como reenvio;
- são permitidos no máximo três reenvios em uma janela de 24 horas.

As únicas transições previstas são:

```text
PENDENTE → CONFIRMADO
PENDENTE → EXPIRADO
PENDENTE → FALHA
```

## 4. Rate limit da consulta de CPF

O rate limit se aplica somente à primeira etapa:

- até cinco consultas permitidas por IP em 15 minutos;
- até três consultas permitidas ao mesmo CPF em 24 horas.

As tentativas bloqueadas são persistidas para rastreabilidade, mas não entram nas
contagens e não prolongam as janelas. O envio final do cadastro e o reenvio de
confirmação não usam esse rate limit.

Cada consulta exige um `request_id` UUID:

- a repetição do mesmo `request_id` com os mesmos dados reutiliza o resultado;
- o mesmo `request_id` com dados diferentes gera conflito interno;
- a avaliação e o registro ocorrem na mesma transação;
- locks consultivos transacionais são obtidos em ordem determinística para evitar
  corrida entre os limites de IP e CPF.

## 5. Proteção dos identificadores

O rate limit persiste somente HMACs:

- algoritmo HMAC-SHA-256;
- saída hexadecimal lowercase de 64 caracteres;
- separação de domínio com os prefixos `ip:` e `cpf:`;
- segredo exclusivo em `AUTH_RATE_LIMIT_HMAC_SECRET`;
- segredo em Base64 que represente no mínimo 32 bytes.

IP e CPF brutos nunca são persistidos na tabela de tentativas. IP ausente ou
inválido falha de forma fechada, sem liberar a consulta. Inicialmente, as tentativas
serão preservadas sem exclusão automática.

### Origem do IP

A Server Action considera os headers nesta ordem:

1. `x-vercel-forwarded-for`, quando fornecido pela plataforma confiável;
2. primeiro endereço de `x-forwarded-for`;
3. `x-real-ip`.

Listas completas nunca são tratadas como um único IP. `127.0.0.1` e `::1` são
aceitos explicitamente para desenvolvimento local. IP ausente ou inválido falha
de forma fechada.

Em produção, esses headers somente são confiáveis quando a aplicação está atrás
do proxy ou da plataforma configurada. Não se deve expor diretamente uma origem
que permita ao visitante forjá-los.

## 6. Vínculo temporário entre as etapas

O navegador nunca recebe `funcionario_id`, CPF normalizado, HMAC ou motivo interno
da decisão.

Depois de uma consulta elegível, o backend emite um identificador opaco protegido
com AES-256-GCM. O conteúdo mínimo inclui:

- versão do formato;
- `funcionario_id`;
- `request_id` da consulta aprovada;
- emissão e expiração.

O conteúdo é cifrado e autenticado, não apenas codificado. Alterações, tokens
expirados ou formatos inválidos são rejeitados genericamente. A validade máxima é
de 15 minutos.

O segredo exclusivo:

```text
AUTH_REGISTRATION_STEP_SECRET
```

deve ser Base64 canônico e representar no mínimo 32 bytes. Ele é usado somente no
servidor e não reutiliza o segredo do rate limit, a chave do Supabase ou a senha
do banco.

## 7. Orquestração com Supabase Auth

A URL pública da aplicação vem de `APP_URL`. A confirmação é concluída pela rota:

```text
/auth/confirm
```

Essa rota aceita somente `type=email`, recebe o token hash enviado pelo Supabase e
chama `verifyOtp`. O token e os parâmetros da URL nunca são propagados para os
redirecionamentos.

O template **Confirm signup** do Supabase deverá apontar para:

```text
{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email
```

Essa configuração manual ainda precisa ser realizada e validada no projeto
Supabase.

Quando `verifyOtp` retorna usuário e sessão válidos, a sessão é mantida nos
cookies e a pendência é confirmada de forma idempotente:

- sucesso direciona para `/acesso-pendente`;
- falha temporária do banco preserva a sessão e também direciona para
  `/acesso-pendente`, permitindo nova tentativa pelo bootstrap;
- token inválido ou vínculo inconsistente direciona para
  `/auth/confirmacao-invalida`;
- inconsistência encerra somente a sessão corrente e nunca cria usuário local.

Durante o `signUp`, o backend gera um nonce UUID temporário e o envia em:

```text
user_metadata.signup_nonce
```

O nonce serve apenas para comprovar que a resposta corresponde à tentativa
recém-iniciada. Ele nunca pode ser usado para autorização.

Depois de comprovar que a conta é nova e pertence à tentativa:

1. preservar o restante de `app_metadata` e `user_metadata`;
2. gravar o vínculo confiável em `app_metadata.funcionario_id`;
3. remover `user_metadata.signup_nonce`;
4. manter a pendência local para a confirmação posterior.

Uma sessão retornada pelo `signUp` indica configuração inválida: a confirmação de
e-mail obrigatória não está habilitada como esperado.

A Server Action da segunda etapa usa a implementação real do gateway e chama
`signUp`. O envio efetivo da mensagem fica sob responsabilidade do SMTP
configurado no Supabase. Os seguintes itens ainda exigem configuração e validação
manual no projeto:

- Site URL;
- Redirect URL para `/auth/confirm`;
- SMTP;
- template **Confirm signup**.

Após o envio aceito, a interface direciona para:

```text
/cadastro/verifique-seu-email
```

A página não exibe o e-mail completo e orienta a verificar a caixa de entrada e
o spam. O fluxo não autentica automaticamente o visitante.

Em compensações:

- somente uma conta comprovadamente nova pode ser excluída;
- uma conta preexistente ou de origem ambígua nunca pode ser alterada nem excluída;
- nenhum usuário local é criado antes da confirmação.

## 8. Falhas e compensações

Os códigos de falha da pendência são:

```text
AUTH_SIGNUP_FALHOU
APP_METADATA_FALHOU
COMPENSACAO_AUTH_FALHOU
```

Uso:

- `AUTH_SIGNUP_FALHOU`: o cadastro no Auth não foi concluído ou sua resposta não
  comprovou uma conta nova válida;
- `APP_METADATA_FALHOU`: falhou a gravação do vínculo confiável;
- `COMPENSACAO_AUTH_FALHOU`: falhou a exclusão da conta nova durante a compensação.

Se o reenvio falhar, o sistema tenta restaurar contador, início da janela e
validade anteriores. Se a restauração perder uma disputa de concorrência, a
tentativa permanece consumida; o estado mais novo não é sobrescrito.

## 9. Auditoria

A criação de uma pendência e cada mudança de status são auditadas na mesma
transação da alteração:

- `usuario_id = null`, pois o cadastro é público;
- `request_id` é obrigatório no serviço;
- a auditoria registra somente dados operacionais necessários.

Não geram auditoria geral:

- consulta de CPF;
- decisão de rate limit;
- reenvio de confirmação;
- gravação isolada do `auth_user_id`.

Não podem entrar na auditoria:

- CPF;
- IP;
- HMAC de IP ou CPF;
- senha;
- token;
- nonce;
- e-mail completo.

## 10. Persistência e RLS

A migration `0003_cadastro_publico` cria:

```text
cadastros_pendentes
tentativas_cadastro_publico
```

As duas tabelas possuem RLS habilitada e nenhuma policy pública, para `anon` ou
para `authenticated`. A migration foi aplicada com sucesso nos schemas `test` e
`public`. No `public`, as tabelas foram iniciadas sem registros e nenhuma conta
Auth, usuário local ou Admin foi criada.

## 11. Estado da implementação

Já estão implementados:

- services e repositories;
- HMAC e rate limit;
- gestão e transição das pendências;
- orquestração do cadastro com um gateway de Supabase Auth;
- rota `/auth/confirm`;
- confirmação e recuperação idempotentes;
- bootstrap do usuário local;
- página `/cadastro` em duas etapas;
- Server Actions de consulta e criação;
- vínculo opaco de 15 minutos entre as etapas;
- extração segura do IP;
- página `/cadastro/verifique-seu-email`;
- páginas `/acesso-pendente` e `/auth/confirmacao-invalida`;
- formulário funcional em `/login`, logout por Server Action e proteção inicial
  das rotas privadas.

O gateway do Supabase foi validado somente com mocks. Nenhuma chamada real ao
Supabase Auth foi executada.

Continuam pendentes a configuração manual do Supabase e a validação do fluxo
contra o Auth e SMTP reais.

## 12. Criação e estados do usuário local

Após a confirmação e na primeira requisição autenticada, o bootstrap cria o
usuário local com:

```text
AGUARDANDO_ACESSO
```

Estados locais:

```text
AGUARDANDO_ACESSO
ATIVO
INATIVO
```

Transições:

```text
primeiro perfil ativo
→ ATIVO

remoção ou inativação de todos os perfis
→ AGUARDANDO_ACESSO
```

A transição automática não altera usuário `INATIVO`.

## 13. Login e Admin

Todo login passa por Server Action, chama `signInWithPassword` e valida a
identidade com `getClaims()`. `getSession()` não é usado como fonte confiável para
autorizar acesso.

Depois da autenticação:

- Admin `ATIVO` acessa `/` sem depender de funcionário ou perfil;
- usuário regular `ATIVO`, com vínculo local consistente, acessa `/`;
- usuário `AGUARDANDO_ACESSO` segue para `/acesso-pendente`;
- usuário `INATIVO`, inexistente ou com vínculo conflitante tem a sessão atual
  encerrada e recebe resposta genérica.

A rota `/` está protegida no servidor. O proxy permanece limitado à renovação da
sessão e não carrega Prisma, perfis ou permissões. O logout encerra somente a
sessão atual e redireciona para `/login`.

Admin não depende de perfil e pode existir histórico de contas Admin inativas.
Somente uma conta Admin pode estar ativa. O cadastro público nunca cria uma conta
Admin.

O dashboard e o layout autenticado estão implementados. O botão de logout encerra
somente a sessão atual. A navegação funcional dos módulos, suas métricas e seus
atalhos permanecem pendentes até a implementação de cada área.
