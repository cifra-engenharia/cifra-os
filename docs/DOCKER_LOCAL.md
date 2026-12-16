# Docker local do CIFRA

## Uso diário

Execute `npm run dev` e abra http://127.0.0.1:3100.
O comando valida a seção DEV do único `.env`, inicia o Docker Desktop no Windows
quando necessário, aguarda o daemon, executa Compose e espera banco/Auth antes de
iniciar o Next. Containers já disponíveis são reutilizados. Falhas interrompem
 a inicialização; não há fallback para produção. Em outros sistemas, inicie o
Docker manualmente. Pré-requisitos: Docker Desktop instalado, Node 22.14 e
 dependências instaladas.

O Compose em `infra/local/compose.yaml` mantém PostgreSQL 17, Supabase Auth
(GoTrue), HAProxy e Mailpit. Next roda no host, porta interna 3101. O gateway
atende o navegador na porta 3100 e Auth na 55321; PostgreSQL usa 55322 e Mailpit
55324. Todas as portas Docker publicadas estão vinculadas a 127.0.0.1.
Studio, Storage, Realtime e PostgREST não fazem parte da infraestrutura atual.
O modelo de confirmação do cadastro local é servido pelo gateway para o Auth.
O e-mail aparece no Mailpit e seu link abre `/auth/confirm` na aplicação local.

## Configuração única

`.env`, ignorado pelo Git, contém valores reais com três prefixos:

- `DEV_*`: aplicação, Docker, chaves criptográficas e contas locais.
- `TEST_DATABASE_URL` e `TEST_DIRECT_URL`: PostgreSQL local, schema test.
- `PROD_*`: valores reais do ambiente de produção, usados apenas por comandos de produção.

O carregador converte somente a seção selecionada para os nomes esperados pela
aplicação. Não aceita os arquivos automáticos antigos nem variáveis sem prefixo.
Dev/test rejeitam conexões remotas e parâmetros que sobrescrevam o destino da URL.
Variáveis genéricas herdadas não substituem a seção selecionada. Nunca imprima
`.env` ou a configuração expandida do Compose em logs/commits/issues.

A consolidação preserva valores, chaves e senhas existentes. Os arquivos antigos
ficam em `.local-secrets-backup/`, ignorado pelo Git, fora da leitura do Next.
É uma cópia de segurança, não outra configuração ativa. Não apague essa pasta
ou o volume sem autorização. Credenciais de login estão em
`DEV_LOCAL_ADMIN_*` e `DEV_LOCAL_REGULAR_*` no próprio `.env`.

## Primeira preparação de uma máquina

Copie `.env.example` para `.env`, preencha as URLs TEST e senha local.
Substitua os placeholders DEV ou remova as chaves geráveis (Auth, HMAC,
criptografia e senhas de contas) para que `npm run local:configure` as gere.
Esse comando preserva valores existentes, inclusive os de PROD. Nunca gere
novas chaves para um volume existente: restaure as originais.

Após revisar as migrations e autorizar a preparação local, execute
`npm run local:prepare`. Esse comando explícito configura, gera Prisma,
sobe containers, aplica migrations/seeds em dev/test e provisiona contas
sintéticas. Docker deve estar disponível para esse comando de preparação.
Nenhum startup diário aplica migrations, seeds, reset ou altera contas.

## Dados e comandos

O volume `cifra-local_database` é preservado. Desenvolvimento usa schema dev;
integrações usam test com dados próprios. Auth usa banco cifra_auth com role
própria. Schemas separados não constituem uma fronteira de segurança.

- `npm run local:status`: estado dos containers.
- `npm run local:stop`: para containers preservando os dados.
- `npm run local:up`: inicia containers com Docker já disponível.
- `npm run db:dev:migrate` / `db:test:migrate`: migrations locais explícitas.
- `npm run test:integration`: testes no schema test; não inicia nem reseta banco.
- `npm run test:local-config`: testes sintéticos de seleção e inicialização.

Não use `docker compose down -v`, reset ou exclusão do volume. Não rode suítes
simultaneamente no mesmo schema. Se a porta 3101 estiver ocupada, utilize o
processo existente ou encerre-o no terminal de origem.

## Build de validação local — DAN-51

Use `npm run build:dev` para compilar com a seção DEV e o schema `dev` do Docker.
Pare o servidor Next de desenvolvimento antes de compilar, pois ambos geram
arquivos em `.next`. Após a validação, retome com `npm run dev`.

O comando mantém `NODE_ENV=production`, exigido pelo build otimizado, e gera
internamente `LOCAL_BUILD=1` somente para essa execução. Banco e Auth precisam
continuar locais; banco/schema divergente, parâmetros que sobrescrevam a conexão
e execução na Vercel são rejeitados. Não configure esse marcador no `.env`:
valores herdados ou escritos nas seções DEV/PROD são descartados. Build/start
normais não recebem a exceção, e o ambiente de produção continua exigindo public.

O artefato compilado usa URLs públicas de DEV e serve apenas à validação local.
Não reutilize esse artefato em produção: a publicação exige novo build com a
configuração de produção e sua autorização específica. O comando não inicia
containers, aplica migrations/seeds ou publica a aplicação.

## Produção

`npm run build`, `npm start`, comandos Prisma public e seed public selecionam
PROD quando executados localmente. Não fazem deploy por si só. Na plataforma,
sem arquivo .env, permanecem compatíveis com variáveis já injetadas pelo deploy.
Para migrations em public, siga o [checklist](modelos/CHECKLIST_APLICACAO_MIGRATIONS.md).
Confira todas as pendências e use `npm run db:public:deploy -- --approved`
somente após aprovação dos testes locais e autorização específica de produção.
A consolidação não acessa nem altera produção.

## Validação completa em 10/11/2026

Após corrigir as fixtures, passaram 1.072 testes unitários, 333 integrações e
15 testes da configuração local. Comandos: npm run test -- --maxWorkers=2,
npm run test:integration e npm run test:local-config. Lint e typecheck passaram.

As integrações usam somente Docker/schema test. As 39 tabelas de dev tiveram
seus conteúdos comparados por hashes antes/depois e permaneceram idênticas.
Sem reset, alteração de constraints, migrations aplicadas ou acesso a produção.

As fixtures de Admin usam rollback; a concorrência é verificada em conexões
reais por pg_blocking_pids. Contagens comparam estado anterior/posterior; o seed
é preparado antes da verificação de idempotência; migrations são comparadas
com os diretórios versionados. O teste React aguarda a resposta assíncrona
controlada antes da navegação. Revisão independente sem apontamentos pendentes.

## Histórico de falhas anteriores — superado pela validação acima

Os registros abaixo descrevem as execuções anteriores e não o resultado atual.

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
