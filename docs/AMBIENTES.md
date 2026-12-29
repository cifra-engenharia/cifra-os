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
solicite autorização específica para produção, indicando destino, mudanças e migrations envolvidas (ou sua ausência).
Essas aprovações permanecem separadas. Não use produção como ambiente de teste.

## Desenvolvimento e validação local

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

O ensaio manual de notificações em produção foi autorizado
em 29/10/2026 e realizado em 30/10/2026, com dados sintéticos e envio controlado.
O resultado está na [ADR-023](adrs/ADR-023-entrega-email-smtp.md). Esse registro
histórico não constitui autorização permanente para novos ensaios. Testes
automatizados permanecem no Docker local; publicação, Git e migrations seguem
as aprovações próprias do fluxo.

### Da validação local à autorização para publicar

1. Se a tarefa exigir mudança no banco, explique a alteração e aguarde aprovação antes de editar. Revise a migration versionada e valide-a no Docker local. Use o schema `dev` para validação manual e `test` para integrações com dados próprios.
2. Apresente na conversa o que mudou, as verificações executadas, os resultados e as pendências. Sugira uma mensagem de commit. Aguarde pedido explícito para fazer commit, enviar a branch ou abrir um PR.
3. Aguarde a aprovação explícita dos testes locais. Só depois peça autorização para publicar. Informe destino, mudanças, migrations envolvidas (ou sua ausência) e a ação prevista, inclusive merge na `main` que dispare deploy. Aguarde essa autorização antes de executar.

## Aplicação no destino autorizado

Siga as aprovações previstas no [AGENTS.md do projeto](../AGENTS.md). Operações destrutivas exigem autorização específica.

Na finalização, revise o diff aprovado, valide o destino na seção `PROD_*` de `.env`, confira
o procedimento de recuperação e a comunicação, e compare **todas** as migrations pendentes
com o escopo aprovado. `migrate deploy` aplica todas as pendentes; se houver
alguma não aprovada, não execute. Coordene migration e deploy do código conforme
sua compatibilidade. Migrations aditivas compatíveis podem preceder o código.

Antes e depois da aplicação, confira o estado com `npm run db:public:status`.
Após a aprovação dos testes locais e a autorização específica do usuário na
conversa, execute `npm run db:public:deploy -- --approved`. O script exige
`--approved` como único argumento e schema `public` explícito na URL.
O argumento declara a autorização recebida. O script não verifica a conversa.
`npm run db:migrate:deploy -- --approved` usa a mesma proteção.

A aplicação dispensa identificador de entrega e registro no Linear. O backup
é opcional. Não é preciso criar, comprovar ou solicitar dispensa de backup
para aplicar migrations. Se houver backup, preserve o acesso restrito.

Preserve o isolamento dos dados e credenciais de teste. Revise e execute
explicitamente os seeds necessários ao produto, sem fixtures ou credenciais.
Registre o destino, as migrations aplicadas e o resultado das verificações.
Se houver falha, informe até onde a aplicação avançou e o que ficou pendente.
A aplicação de migrations é uma operação separada do startup, do build e do merge.

Consulte [o checklist](modelos/CHECKLIST_APLICACAO_MIGRATIONS.md) e
[as decisões pendentes](DECISOES_PENDENTES.md). `migrate deploy` não utiliza shadow
database; ele continua necessário para workflows de geração que o exijam.

## Origem de fotos do RH

O servidor escolhe uma origem por ambiente. Nenhuma falha no serviço autenticado ativa o Netlify automaticamente. Uma opção desconhecida desativa a busca.

- **Serviço por ID (padrão)**. Deixe `FOTOS_RH_ORIGEM` ausente. Configure `FOTOS_RH_URL` e `FOTOS_RH_TOKEN` no servidor para consultar por HTTPS o caminho base seguido de `/<id interno do funcionário>`, com token Bearer e sem parâmetros nem redirecionamentos. Sem configuração completa, aparecem as iniciais.
- **Acervo da intranet por CPF**. Após revisão do responsável pelo acervo, defina `FOTOS_RH_ORIGEM=netlify` no servidor e publique a configuração. No arquivo local, as variáveis têm prefixo `DEV_`. Nunca use prefixo público. Esse modo ignora URL e token do serviço por ID. Para desativá-lo, retire a opção e reinicie ou publique novamente.

O modo Netlify transmite os 11 dígitos do CPF do funcionário vinculado no caminho HTTPS de `intranet-cifra.netlify.app/funcionarios/`. A hospedagem pode registrar esse caminho. Os arquivos são públicos mesmo quando o usuário desativa a exibição no CIFRA OS. A rota interna não entrega o endereço ao navegador. Não capture URLs de saída nos registros ou ferramentas de monitoramento. Use apenas origem simulada durante testes com dados fictícios.

Publique a pasta como de costume. Mantenha um arquivo por CPF, sem pontuação, preservando zeros iniciais. A primeira imagem válida vence na ordem `.jpeg`, `.jpg`, `.png`. Ao trocar de extensão, retire a versão antiga. O servidor aceita JPEG ou PNG de até 2 MiB, sem redirecionamento, com quatro segundos para o conjunto das tentativas. Uma resposta 404 ou imagem inválida permite tentar a próxima extensão. Falhas de rede e outros erros HTTP interrompem a consulta.

Cada instância guarda em memória até 32 MiB de fotos válidas do Netlify, por até uma hora desde a consulta. Falhas não são armazenadas. Após publicar, recarregue a tela depois desse prazo. Se as iniciais persistirem, confira vínculo, preferência, configuração, nome, extensão e tamanho do arquivo. Os avisos de transporte e HTTP omitem identificadores.
