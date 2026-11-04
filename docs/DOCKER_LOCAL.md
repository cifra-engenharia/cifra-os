# Docker local do CIFRA

Preparação avulsa autorizada em 30/10/2026. O ambiente usa PostgreSQL 17,
Supabase Auth (GoTrue), HAProxy e Mailpit. São os serviços necessários ao
monólito atual, que acessa dados por Prisma. Studio, Storage, Realtime e
PostgREST não fazem parte desta configuração.

## Preparação

Pré-requisitos: Docker Desktop em execução, Node 22.14 e dependências do projeto
instaladas. Não é necessário instalar a CLI do Supabase.

Configure `.env.test.local` com credenciais **exclusivamente locais**:

```dotenv
POSTGRES_PASSWORD="SENHA_LOCAL"
TEST_DATABASE_URL="postgresql://postgres:SENHA_LOCAL@127.0.0.1:55322/postgres?schema=test"
TEST_DIRECT_URL="postgresql://postgres:SENHA_LOCAL@127.0.0.1:55322/postgres?schema=test"
```

Codifique caracteres especiais da senha nas URLs. O configurador rejeita host
remoto, banco/porta/schema diferentes ou senhas divergentes. Ele não lê
`.env.local`, que continua reservado ao ambiente compartilhado.
As URLs locais aceitam somente o parâmetro `schema`, sem repetições. Parâmetros
como `host`, `port`, `user`, `password` e `options` são rejeitados para impedir
que o driver sobreponha o destino local validado; a aplicação e os testes usam
a mesma restrição.

```powershell
npm run local:prepare
npm run dev
```

`local:prepare` configura os arquivos locais, inicia os containers, aguarda o
Auth, gera o client Prisma, aplica migrations e seeds em `dev`/`test` e cria as contas sintéticas em
`dev`. Migrations devem ser revisadas antes de repetir a preparação
em uma branch com alterações novas. Nenhum comando usa `db push` ou reset.

| Serviço | Endereço |
| --- | --- |
| Aplicação | http://127.0.0.1:3100 |
| Auth | http://127.0.0.1:55321/auth/v1 |
| PostgreSQL | 127.0.0.1:55322, banco `postgres` |
| Caixa de e-mails do Auth | http://127.0.0.1:55324 |

O Next executa em `127.0.0.1:3101`; use a porta **3100** no navegador. O gateway
encaminha o IP exigido pelo controle de tentativas. Em Docker Desktop ele acessa
o Next por `host.docker.internal`. Esta configuração foi preparada para Windows;
Linux nativo pode exigir ajuste explícito de rede para alcançar o Next no host.
Todas as portas publicadas do Docker estão vinculadas a `127.0.0.1`.

Se a porta 3101 já estiver ocupada por um Next deste repositório, reutilize esse
processo ou encerre-o no terminal que o iniciou antes de executar `npm run dev`.

## Contas locais

- Admin: `admin.local@cifraengenharia.com.br`, ativo e sem funcionário/perfil.
- Regular: `regular.local@cifraengenharia.com.br`, ativo, com funcionário e
  vínculo sintéticos, metadata correspondente e perfil **Consulta Licitações**.

As senhas aleatórias ficam em `.env.docker-accounts.local`, ignorado pelo Git.
Abra esse arquivo localmente para fazer login; não cole seus valores em logs,
issues ou commits. Os endereços usam o domínio exigido pela aplicação, mas são
fixtures locais: o Auth entrega e-mails somente ao Mailpit. As notificações SMTP
da aplicação ficam desativadas e suas credenciais de desenvolvimento vazias.

`npm run local:users` pode ser repetido: não redefine senha, status ou perfis de
contas existentes. Recusa identidades sem o marcador da fixture ou outro Admin
ativo. Não recria o bootstrap de produção; é um script explícito restrito a
`dev` e aos endereços locais. Se a senha for alterada pelo sistema, o arquivo de
credenciais original não é atualizado automaticamente.

## Uso diário e próximas tarefas

```powershell
npm run local:up
npm run dev
# Em outro terminal, após revisar migrations da tarefa:
npm run db:dev:migrate
npm run db:test:migrate
npm run test:integration
```

- `npm run local:status`: estado dos serviços.
- `npm run local:stop`: interrompe serviços e preserva o volume.
- `npm run test:local-config`: verifica as proteções de destino do configurador.
- `npm run local:logs`: diagnóstico local; não publique logs sem revisão.

O volume `cifra-local_database` preserva `dev`, `test` e o banco separado de Auth
`cifra_auth`. O provedor usa uma role própria, sem superusuário, dona apenas
desse banco. Os comandos Prisma usam a role local `postgres`; schemas separados
evitam mistura funcional, mas não são uma fronteira de segurança.

As integrações usam Auth simulado e dados próprios em `test`. Nunca devem usar
as contas manuais de `dev`. Não rode suítes simultaneamente no mesmo schema.
Falhas de limpeza devem ser investigadas; não desabilite constraints para
forçar testes verdes.

`.env.docker.local` guarda credenciais do Docker; `.env.development.local`
guarda as da aplicação. O configurador preserva uma cópia inicial com sufixo
`.before-docker`, também ignorada pelo Git. Guarde esses arquivos junto do
volume: apagar a configuração com o volume existente gera divergência de
credenciais. Reexecutar a configuração preserva as chaves já geradas.

Não use `docker compose down -v`, não exclua o volume e não execute reset sem
aprovação específica. Esta preparação não faz backup nem altera produção.

Referência: [Supabase com Docker](https://supabase.com/docs/guides/self-hosting/docker).

## Pendências conhecidas da suíte existente

Na preparação de 30/10/2026, a execução completa teve 216 testes aprovados e 62
falhas. Duas falhas de RLS eram ausência das roles `anon`/`authenticated` no
PostgreSQL local: o init agora as cria sem login, superusuário ou bypass de RLS;
a suíte `admin/secrets.test.ts` foi reexecutada e seus 16 testes passaram.

Há incompatibilidades preexistentes: a limpeza em `admin/pendencias.test.ts`
tenta excluir o último Admin, contrariando a constraint da migration 0023 e
deixando dados em `test`, o que provoca falhas posteriores de unicidade e
contagens. `database/core-constraints.test.ts` ainda espera somente as cinco
primeiras migrations, enquanto o repositório contém 25. O ambiente recém-criado
terminou essa execução com resíduos de 16 usuários de teste (um Admin ativo).
As duas contas manuais em `dev` não foram afetadas.

A suíte completa não está aprovada. Corrigir as fixtures existentes e planejar
a limpeza de `test` exige tarefa própria; não faça reset nem remova o guard
para ocultar falhas. A fixture transacional existente
`tests/integration/admin-transfer-fixture.ts` é uma referência para a correção.

Na verificação dirigida da DAN-40 em 03/11/2026, as fixtures de
`auth/authorization.test.ts` (um caso), `admin/substituicao-admin.test.ts`
(sete casos) e `admin/substituicao-admin-concurrency.test.ts` (um caso) tentaram
criar outro Admin ativo e falharam na unicidade, antes de executar seus cenários.
Esses preparadores pressupõem um schema sem Admin, incompatível com os resíduos
preservados. Não remova o Admin existente nem desative a constraint para fazê-los
passar; a adaptação dessas fixtures continua fora das correções da DAN-40.

As correções autorizadas da DAN-40 sincronizam a transação do probe de recuperação
antes de consultar seu bloqueador por PID. A integração de falha SMTP usa relógio
controlado; outro caso verifica orçamento consumido na preparação, permanência
da entrega pendente e retomada posterior, sem alterar os limites de produção.

Na DAN-53 (04/11/2026), nove casos de `admin/entregas-notificacao.test.ts`
também falharam na preparação: `fixture()` tenta criar outro Admin ativo,
violando a unicidade em `tipo_usuario`. Os dois casos independentes dessa
fixture passaram. A suíte específica da gestão SMTP utiliza transações com
rollback e Admin sintético inativo, preservando os dados anteriores; seus
cinco casos e os 16 casos da base criptográfica passaram. Não houve reset
nem alteração dos guards para contornar essa limitação.
