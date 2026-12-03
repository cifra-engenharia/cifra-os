# Desenvolvimento, testes e aplicação após aprovação

## Configuração vigente — 10/11/2026

Decisão aprovada: um único `.env` ignorado pelo Git contém os valores reais de
DEV, TEST e PROD. O desenvolvimento usa PostgreSQL e Auth no Docker local;
não copia dados nem credenciais de produção.

| Uso | Seção do .env | Destino |
| --- | --- | --- |
| `npm run dev` | `DEV_*` | Docker / dev |
| `npm run build:dev` | `DEV_*` | Build otimizado para validação local / dev |
| Integrações e Prisma test | `TEST_*` | Docker / test |
| Build/start local e Prisma public | `PROD_*` | Ambiente configurado / public |

`npm run dev` inicia Docker Desktop no Windows se necessário, aguarda os
serviços e abre o servidor Next. Acesse http://127.0.0.1:3100.
O Compose existente e seu volume são preservados. Não aplica migrations ou
seeds ao iniciar. Comandos e preparação: [Docker local](DOCKER_LOCAL.md).

Os arquivos antigos foram arquivados em `.local-secrets-backup/`, ignorado
pelo Git e sem leitura automática. A configuração usa prefixos explícitos,
sem fallback de DEV para PROD. A plataforma de deploy continua recebendo suas
variáveis existentes; esta alteração local não publica nem acessa produção.

Primeiro valide localmente e obtenha aprovação dos testes. Somente depois
solicite autorização específica para produção, incluindo destino e migrations.
Essas aprovações permanecem separadas. Não use produção como ambiente de teste.

## Durante a issue

### Conexões da aplicação

O `PrismaPg` da aplicação limita cada instância a uma conexão, aguarda até 10 s
por uma conexão disponível e fecha conexões ociosas após 1 s. O valor baixo
evita que uma única instância consuma boa parte do pool de sessão. Com o limite
de 15 sessões observado no pooler em 03/12/2026, 15 instâncias simultâneas
podem ocupar todas as vagas, antes de contar outros consumidores do banco.
Um ensaio local com 20 clientes independentes e limite de 15 conexões reproduziu
`P2039` em cinco clientes no PgBouncer em modo de sessão. No Supavisor oficial
2.10.2, também com limite 15, cinco clientes receberam `EMAXCONNSESSION`
(`P2010` na consulta SQL direta), enquanto os 20 concluíram no modo de transação.
O pico observado no PostgreSQL foi de 17 conexões do container Supavisor,
incluindo conexões auxiliares de autenticação; `pool_size` limita cada pool,
não o total de conexões auxiliares. Portanto, o limite por
instância sozinho não elimina o erro quando há mais instâncias que vagas.
Acompanhe sessões, fila, tempo de espera e erros `EMAXCONNSESSION` após uma
publicação autorizada.

Para tráfego da Vercel, a URL de transação do Supabase usa o host do pooler e
porta `6543`. Mantenha `DIRECT_URL` na conexão direta, porta `5432`, para
migrations. Os ensaios locais com PgBouncer e Supavisor em modo de transação
cobriram consultas Prisma, SQL direto com `search_path=test` e transações. No
Supavisor, também passou a edição concorrente de um portal com 25 itens, sem
conteúdo parcial nem divergência na auditoria. O `PrismaPg` atual não
gera nomes de prepared statements por padrão. O ensaio não substitui a
verificação no Supavisor hospedado, cuja versão e configuração podem diferir.
O `.env.example` mostra a URL de transação
proposta; alterar `PROD_DATABASE_URL` local ou `DATABASE_URL` na Vercel exige a
aprovação dos testes e a autorização específica de produção. Copie o endereço
exato do painel Supabase, sem deduzir o host pelo nome da região.
O carregamento da aplicação em produção rejeita uma URL do pooler compartilhado
Supabase na porta `5432`, para evitar publicar somente o limite por instância
e manter o modo que reproduziu `P2039`. A URL real precisa ser atualizada na
mesma aplicação autorizada; sem isso, a aplicação não inicia.

### Deploy automático somente da `main`

Em 12/11/2026, o usuário autorizou desativar os Previews automáticos de todas
as branches, substituindo a exceção anterior de `feat/adm`. No projeto
`cifra-os`, foi aplicada pela API da Vercel a configuração
`previewDeploymentsDisabled: true`. A validação das branches continua no
Docker local. Não reutilize credenciais de produção para habilitar Preview.

No projeto `cifra-os` da Vercel, em **Settings → Build and Deployment → Ignored
Build Step**, foi salvo o comportamento **Custom** com o comando:

```sh
if [ "$VERCEL_ENV" = "production" ] && [ "$VERCEL_GIT_COMMIT_REF" = "main" ]; then exit 1; else exit 0; fi
```

A opção **Enable access to System Environment Variables** está habilitada.
Conforme a [documentação da Vercel](https://vercel.com/kb/guide/how-do-i-use-the-ignored-build-step-field-on-vercel),
saída `0` cancela o build e saída `1` permite continuar. A condição permite
continuar somente em produção na `main`; os demais ambientes e branches são
ignorados. Deployments anteriores permanecem no histórico.

A API aceitou a atualização. A consulta resumida do projeto não expõe esses
dois campos para releitura. Esta alteração de configuração não autoriza merge
ou deploy. Para reativar Previews, é necessária autorização específica,
revisão das duas configurações e preparação de banco/Auth isolados.

A DAN-57 teve ensaio manual de notificações na produção existente autorizado
em 29/10/2026 e realizado em 30/10/2026, com dados sintéticos e envio controlado.
O resultado está na [ADR-023](adrs/ADR-023-entrega-email-smtp.md). Esse registro
histórico não constitui autorização permanente para novos ensaios. Testes
automatizados permanecem no Docker local; publicação, Git e migrations seguem
as aprovações próprias do fluxo.

1. Implemente e revise a migration versionada na branch da issue.
2. Aplique em `dev` e `test` locais; valide UI, regras, auditoria e integrações.
3. Publique a entrega em Ready for Review, indicando migrations e resultados.
4. Aguarde a aprovação explícita dos testes locais. Só então solicite autorização
   específica para aplicar as alterações no destino compartilhado/produção.

## Após aprovação humana

Conforme decisão de 03/11/2026 registrada em `AGENTS.md`, a aprovação dos testes
locais não autoriza aplicar em produção. Somente depois dela, solicite e aguarde
autorização específica para deploy e/ou migrations, identificando o destino e
o escopo. Essa regra vale também para tarefas avulsas e merges que disparem deploy.
Respeite o checklist de banco. A autorização não cobre migrations de outras
issues nem operações destrutivas não explicitamente aprovadas.

Na finalização, revise o diff aprovado, valide o destino na seção `PROD_*` de `.env`, confira
backup/recuperação e comunicação, e compare **todas** as migrations pendentes
com o escopo aprovado. `migrate deploy` aplica todas as pendentes; se houver
alguma não aprovada, não execute. Coordene migration e deploy do código conforme
sua compatibilidade. Migrations aditivas compatíveis podem preceder o código.

```powershell
npm run db:public:status
npm.cmd run db:public:deploy -- --approved-issue=DAN-74
npm run db:public:status
```

O argumento registra a declaração do operador; não consulta Linear nem verifica
aprovação automaticamente. O comando exige schema `public` explícito na URL.
`db:migrate:deploy` usa a mesma proteção. Não execute o exemplo antes da aprovação
real da DAN-74. Não copie registros de dev/test para public. Seeds necessários
ao produto são revisados e executados explicitamente, sem fixtures ou credenciais.

Registre migrations, destino e verificações na entrega final. Só marque Finished
após integração e aplicação das alterações necessárias no destino. Em falha,
informe o ponto alcançado e mantenha a issue fora de Finished. Nenhum startup,
build ou merge aplica migrations automaticamente.

Consulte [o checklist](modelos/CHECKLIST_APLICACAO_MIGRATIONS.md) e
[as decisões pendentes](DECISOES_PENDENTES.md). `migrate deploy` não utiliza shadow
database; ele continua necessário para workflows de geração que o exijam.
