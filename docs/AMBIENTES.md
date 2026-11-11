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
