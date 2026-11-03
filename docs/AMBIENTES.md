# Desenvolvimento, testes e aplicação após aprovação

Decisão aprovada pelo usuário em 09/10/2026. O desenvolvimento usa Supabase
local (PostgreSQL e Auth no Docker). Não se copiam dados ou credenciais do
ambiente compartilhado.

| Uso | Configuração | Banco/schema |
| --- | --- | --- |
| Navegador (`npm run dev`) | `.env.development.local` | Docker / `dev` |
| Integração automatizada | `.env.test.local` | Docker / `test` |
| Build/start e migrations aprovadas | `.env.local` ou variáveis do deploy | destino compartilhado / `public` |

`public` é um nome de schema, não sinônimo de produção. A preparação histórica
da ADM028 usava `public` em um Docker isolado. O fluxo atual separa `dev` e
`test` para preservar os dados manuais durante as integrações.

## Preparar a máquina

**Configuração vigente (30/10/2026):** use o Compose versionado em
`infra/local/compose.yaml` e siga [Docker local](DOCKER_LOCAL.md).
`npm run local:prepare` inicia PostgreSQL/Auth, aplica migrations/seeds de
`dev` e `test` e provisiona as contas sintéticas autorizadas. `npm run dev`
inicia o Next na porta interna 3101; o navegador usa o gateway na porta 3100.
As referências ADM028/DAN-41 abaixo descrevem ensaios anteriores; seus
containers não são necessários e o novo Compose não oferece Studio.

Inicie Supabase local com PostgreSQL e Auth. Obtenha URLs e chaves dessa
instância via `supabase status` no diretório que a iniciou. Não versione secrets.
A instância existente da ADM028 atende API/Auth em `127.0.0.1:55321`, banco em
`127.0.0.1:55322` e Studio em `127.0.0.1:55323`.

Na DAN-41 (30/10/2026), o usuário autorizou substituir o PostgreSQL de teste
por `cifra-dan41-postgres`, na porta `55322`. A integração usa `test` com Auth
simulado. Na continuação, o pedido de concluir os testes incluiu preparar o
Auth real local e validar `dev`, com contas sintéticas. Veja
[as evidências da DAN-41](autenticacao/SUBSTITUICAO_ADMIN.md#validação-e-situação-local).

O ensaio da DAN-41 usa `cifra-dan41-auth` (GoTrue `v2.197.0`) com banco próprio
`cifra_dan41_auth_v2` e `search_path=auth,public` na conexão do provedor. O gateway
`cifra-dan41-gateway` atende Auth em `127.0.0.1:55321` e a aplicação em
`127.0.0.1:3100`, encaminhando-a ao Next local na porta `3101`, com IP encaminhado.
Nessa configuração de ensaio, o servidor é iniciado com
`node node_modules/next/dist/bin/next dev --hostname 127.0.0.1 --port 3101`.
Chaves e fixtures são exclusivas locais; `.env.local` compartilhado não foi alterado.

Crie `.env.development.local` usando as variáveis de `.env.example`, com:

```dotenv
DATABASE_SCHEMA="dev"
DATABASE_URL="postgresql://postgres:<SENHA_LOCAL>@127.0.0.1:55322/postgres?schema=dev"
DIRECT_URL="postgresql://postgres:<SENHA_LOCAL>@127.0.0.1:55322/postgres?schema=dev"
NEXT_PUBLIC_SUPABASE_URL="http://127.0.0.1:55321"
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY="<CHAVE_PUBLICA_LOCAL>"
SUPABASE_SECRET_KEY="<CHAVE_SERVIDOR_LOCAL>"
APP_URL="http://localhost:3100"
```

Configure também os segredos `AUTH_*` usados pelo projeto com valores exclusivos
locais. O Next carrega esse arquivo antes de `.env.local` em desenvolvimento;
variáveis do processo têm precedência. Não deixe configurações sensíveis locais
ausentes dependerem de valores remotos de `.env.local`. Configure Site URL e
redirects do Auth local para o endereço da aplicação quando testar links.

Em `.env.test.local`, configure `TEST_DATABASE_URL` e `TEST_DIRECT_URL` para
o mesmo PostgreSQL local, com `?schema=test`. Os comandos de teste carregam esse
arquivo explicitamente. As conexões de dev/test rejeitam hosts não locais.
O runtime de desenvolvimento rejeita `public`; o runtime de produção rejeita
`dev`. Reinicie o Next após trocar variáveis.

```powershell
npm run db:dev:migrate
npm run db:dev:seed
npm run db:test:migrate
npm run db:test:seed
npm run dev
```

A aplicação fica em http://localhost:3100. Os seeds criam estados, perfis e
permissões; não criam Auth nem Admin. O comando separado `local:users` cria
somente as fixtures locais autorizadas, conforme [Docker local](DOCKER_LOCAL.md).
Para login, utilize conta fictícia do Auth
local vinculada a usuário local válido no schema `dev`, com as permissões
necessárias. Não desabilite autenticação, não fabrique sessão e não reintroduza
o bootstrap histórico de produção. Provisionamentos adicionais exigem escopo
explícito de fixture local.

Na preparação de 09/10/2026, foi reutilizada a conta fictícia Admin já existente
no Auth do Docker da ADM028: somente seu registro local de usuário foi copiado
do public desse Docker para dev. Não foram copiadas sessões ou dados remotos,
nem criadas credenciais. A conta regular anterior não foi provisionada em dev.

## Durante a issue

### Preview da branch `feat/adm`

Em 03/11/2026, o usuário autorizou desativar os builds automáticos de Preview
de `feat/adm`. O Preview não tem banco/Auth configurados; a validação dessa
branch continua no Docker local. Não reutilize credenciais de produção para
habilitá-lo.

No projeto `cifra-os` da Vercel, em **Settings → Build and Deployment → Ignored
Build Step**, foi salvo o comportamento **Custom** com o comando:

```sh
if [ "$VERCEL_ENV" = "preview" ] && [ "$VERCEL_GIT_COMMIT_REF" = "feat/adm" ]; then exit 0; else exit 1; fi
```

A opção **Enable access to System Environment Variables** está habilitada.
Conforme a [documentação da Vercel](https://vercel.com/kb/guide/how-do-i-use-the-ignored-build-step-field-on-vercel),
saída `0` cancela o build e saída `1` permite continuar. A condição cancela
somente Preview de `feat/adm`; produção e demais branches continuam elegíveis
para build. O deployment anterior com erro permanece no histórico.

A configuração foi conferida após recarregar o painel, e o comando foi
verificado em Bash com sete combinações sintéticas de ambiente/branch. Não foi
disparado outro deployment. Para reativar, restaure **Automatic** nesse campo,
após autorização e preparação de banco/Auth isolados para Preview.

Na DAN-57, o usuário autorizou em 29/10/2026 a futura validação **manual** de
notificações na produção existente da Vercel, informando que o sistema ainda não
tem usuários. Essa declaração não foi verificada no ambiente. O ensaio usará
dados sintéticos e envio controlado para destinatário autorizado; não é preciso
provisionar outro ambiente para essa validação. Isso não altera a proibição de
testes automatizados contra produção nem autoriza operações destrutivas.
Publicação, Git e aplicação de migrations seguem as aprovações próprias do fluxo.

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

Na finalização, revise o diff aprovado, valide o destino em `.env.local`, confira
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
