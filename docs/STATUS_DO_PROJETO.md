# Status do projeto

Snapshot documental em 10/11/2026, baseado na `main` local, commit `6c58a74`.
Código, schema e migrations comprovam implementação no repositório; não
comprovam aplicação em banco ou publicação. Esta curadoria não consultou
produção, não reexecutou testes e não verificou o estado remoto do Linear.

O Linear é a fonte operacional para revisão, aprovações, integração e publicação.
Este documento resume capacidades e limitações; as regras vigentes ficam nos
contratos dos módulos. Decisões abertas estão em [Decisões pendentes](DECISOES_PENDENTES.md).

## GTI — validação local (26/11/2026)

A branch de trabalho `codex/gti-etapa-7`, baseada em `feat/portals`, reúne
gestão de portais, perfis e atribuições, catálogo por localização e histórico.
Consulte o [contrato do módulo](modulos/gti/README.md) e a
[decisão de fronteira](adrs/ADR-028-gestao-de-perfis-no-gti.md).

- **Docker.** PostgreSQL 17 e Supabase Auth locais. Os schemas `dev` e `test`
  estão em dia com 32 migrations. A assinatura da `0032_gti_portais` no banco
  corresponde ao SQL versionado. A conferência encontrou as quatro tabelas com
  segurança por linha, as quatro permissões e os três perfis iniciais em ambos
  os schemas, com 1, 2 e 4 permissões, respectivamente.
- **Fluxos.** No Edge e no schema `dev`, a matriz sintética conferiu criação,
  edição, publicação, retirada e reativação, concessão pelas duas telas e
  conflito de versão `409`. Em 1920×1080 e 390×844, o catálogo abriu o detalhe
  autorizado. Após a última revogação, o cartão sumiu e a URL direta retornou
  `404`. A validação também confirmou a paginação por teclado e o retorno do
  histórico, o redirecionamento legado de perfis, o atalho da Administração para
  atribuições, as capacidades isoladas e a sessão ausente.
- **Checagens estáticas e de interface.** `lint`, `typecheck` e `build:dev`
  passaram. A suíte geral de unidade e interface teve 1.325 aprovados de 1.327.
  Os dois casos que falharam em RH/DP e Licitações passaram na repetição isolada
  dos dois arquivos, com 12 testes aprovados.
- **Integrações.** A suíte geral no schema `test` teve 360 aprovadas de 361.
  As 11 integrações direcionadas de GTI e auditoria administrativa passaram.
  O teste geral da carga de referência falhou novamente isolado. As contagens
  permaneceram iguais entre duas aplicações, mas a contagem absoluta encontrou
  17 perfis e 61 vínculos, diante dos 13 perfis e 60 vínculos do catálogo inicial.
  Os registros extras do schema `test` foram preservados. Os 19 testes de
  configuração local passaram.
- **Revisão independente.** A revisão conferiu o filtro do catálogo, a autorização
  do histórico, as rotas legadas de perfis, a migration 0032 e a carga. Apontou
  que URLs e e-mails colados em campos livres podem ser persistidos na auditoria
  e que o plano original previa um GET próprio do histórico. A página com
  leitura no servidor foi exercitada. A revisão classificou a entrega como
  precisa de correção pela persistência desses dados.
- **Limite dos registros antigos.** O marcador agregado de itens pode omitir
  a indicação do endereço específico que mudou numa edição combinada.

### Correções da etapa 8 (26/11/2026)

As novas gravações de auditoria mascaram trechos de nomes com separadores de
endereço e guardam indicações de mudança para descrições, horários, bases e
endereços. Criação, edição e exclusão foram conferidas no PostgreSQL local.
A leitura de eventos existentes passa pela mesma máscara.

O endpoint `GET /api/gti/portais/[id]/historico` usa a consulta paginada da
página, exige permissão de consulta e responde com `private, no-store`.
No Edge, em 1920×1080 e 390×844, o GET retornou páginas de 20 e 1 eventos
de um histórico com 21 registros. A verificação também cobriu 401 e 403 e
confirmou, no JSON persistido após uma edição autenticada, a ausência das
URLs e dos e-mails da massa sintética. A revalidação direcionada passou com
178 testes e 11 integrações em Docker/`test`. O lint, o typecheck e o
`build:dev` passaram. A revisão independente aprovou as duas correções e
a indicação de alteração quando os nomes mascarados coincidem. O plano
temporário específico da etapa 8 foi removido após a revalidação.

## DAN-62 — testes locais aprovados (16/11/2026)

Base `main` `0e42e3d`, incluindo DAN-65. Regressão limitada ao módulo entregue:
exclui DAN-48 arquivada, produtor RH e DAN-32/DAN-60 canceladas, conforme decisão
do usuário. Migrations locais dev/test em dia (31). Após a primeira rodada com
falhas, as suítes completas separadas passaram: 1.229 unitários e 351 integrações.
A causa das falhas anteriores não foi comprovada; diagnóstico SMTP preservado.
Criação, perfis, status, e-mail e atendimento de pendências avançaram com fixtures
autorizadas no navegador interno em background. Aceite ainda não concluído; evidências,
revisão dirigida, riscos residuais e aprovação pendente no [relatório DAN-62](relatorios/DAN-62-regressao-admin.md).
Correção autorizada da apresentação de acesso negado nas páginas com guard
administrativo compartilhado, preservando permissões. Corrigida também, mediante
autorização, a origem do POST de pendências atrás do gateway (14 testes dirigidos
e ensaio manual passaram). Sem migration, Linear ou produção.
Em 16/11, recuperação e substituição autorizadas avançaram até novo login do
sucessor, único Admin ativo; anterior inativo, sessões removidas e auditoria
conferida. Perfil temporário de recuperação da fixture foi removido. Integrações
dirigidas de e-mail/reconciliação passaram em 30 testes. Novo login do anterior
recusado genericamente; UI não distingue falha de senha de inatividade. Suíte
final passou em 1.232/1.232 testes e revisão preliminar sem bloqueadores materiais.
Testes locais aprovados pelo usuário em 16/11; três commits autorizados. Publicação depende de autorização específica.

## DAN-63 — implementação local (12/11/2026)

Na branch `codex/dan-63-dashboard-administrativo`, a entrada Administração
consulta usuários, pendências e auditoria com permissões próprias por fonte.
Fórmulas e limites: [Dashboard administrativo](DASHBOARD_E_LAYOUT_AUTENTICADO.md#dashboard-administrativo--dan-63).
Passaram 137 testes unitários relacionados, 13 integrações no Docker/schema
`test`, typecheck, lint, formatação dos arquivos alterados e `build:dev`.
Revisão independente preliminar de funcionalidade e segurança sem defeitos
confirmados. Validação manual autenticada concluída: indicadores conferidos com
banco dev, recarga, cancelamento/reabertura de criação, teclado, temas e mobile.
Evidências no contrato do dashboard. Ajuste final de identificação dos logs
validado com RED/GREEN: 30 testes de dashboard/logging, lint dirigido e nova
checagem de tipos passaram. Build completo anterior a esse ajuste. Plano da
DAN-63 removido após concluir as validações; decisões preservadas no contrato.
O impedimento de login foi corrigido com autorização específica em 12/11/2026:
somente a senha do Admin da fixture no Auth Docker local foi sincronizada com
DEV_LOCAL_ADMIN_PASSWORD. Auth aceitou a credencial; sessão de diagnóstico encerrada.
Sem alteração do arquivo de ambiente ou de credenciais de produção.
Sem migration ou alteração de permissões concedidas. Publicação não autorizada.
Usuário aprovou os testes dessa primeira entrega e depois solicitou revisão
visual. A visão executiva escolhida foi implementada com gráficos proporcionais,
temas claro/escuro e responsividade; 26 testes relacionados, 4 integrações de
dashboard, lint e typecheck passaram. Revisão independente sem defeitos
confirmados. Conferência visual em dev concluída; build da revisão aprovado
(51 páginas), com plano temporário removido após validação.
Nova interface e testes locais aprovados pelo usuário, incluindo o ajuste de
recarga por ícone/tooltip. Autorizados os três commits locais por responsabilidade;
push, PR, merge e produção dependem de autorizações específicas.

## DAN-61 — validação local concluída (12/11/2026)

Na branch `codex/DAN-61-idempotencia-operacoes`, o início da substituição do
Admin preserva chave e endereços após erro. A matriz e a cobertura dos quatro
fluxos estão em [Operações críticas](modulos/admin/OPERACOES_CRITICAS.md).
Passaram 160 unitários relacionados, 55 integrações no Docker/schema `test`,
lint, typecheck e build:dev. Revisão independente sem apontamento de código.

Conferência em `dev`: formulário corrigido preservou chave/campos após rejeição
de e-mail existente; prévia/cancelamento de troca de e-mail, consulta ao Auth na
reconciliação, exigência de confirmação e histórico de entregas conferidos.
Ensaios autorizados dos serviços reais em Docker/dev passaram: troca/novo login
e restauração de e-mail; candidatura preparada, retomada e cancelada; restauração
pela reconciliação após resposta perdida; reenvio manual com uma mensagem no
Mailpit e nenhuma nova entrega no replay. Admin original preservado. Evidências
e limites estão no documento de operações críticas. Testes locais aprovados pelo
usuário em 12/11/2026, com autorização somente para commit local. Integração,
push e produção não autorizados nesta etapa; nenhuma migration nova.
Reavaliação independente: pronta para revisão humana, sem pendências técnicas.
Plano DAN-61 e roteiro temporário removidos após encerrar as validações;
evidências permanentes mantidas no documento de operações críticas e no Linear.

## Alteração local em revisão — ambiente unificado

Na branch codex/ambiente-local-unificado, configuração consolidada em .env com
prefixos DEV/TEST/PROD e inicialização Docker automática por npm run dev.
Validada a reutilização dos containers, conexão aos schemas dev/test e resposta
HTTP 200 local. Sem migrations, reset, commit ou acesso a produção nesta tarefa.
Procedimento: [Docker local](DOCKER_LOCAL.md).

Na continuação autorizada, as falhas de testes foram corrigidas: 1.072 unitários,
333 integrações e 15 verificações da configuração passaram; lint e typecheck
passaram. Conteúdo das 39 tabelas de dev preservado por comparação de hashes.
Sem alterações em produção ou commit. As evidências anteriores de falhas abaixo
permanecem como histórico das respectivas entregas.

## Alteração local em revisão — DAN-51

Na branch `codex/dan-51-configuracoes-auditoria`, a categoria Auditoria salva
prazo e alcance da retenção com autorização, confirmação retroativa, versões
e auditoria transacional. Reutiliza tabelas existentes, sem migration nova.
A DAN-51 foi integrada na `main` em `5049020`. O cálculo da DAN-44 está descrito
na nota seguinte; este registro não comprova publicação. Contrato:
[Configurações](modulos/admin/CONFIGURACOES.md#auditoria--dan-51).

O ajuste de build local autorizado em 11/11/2026 acrescenta `npm run build:dev`:
compilação otimizada com DEV/Docker, sem permitir a exceção na Vercel nem
herdá-la nos comandos de produção. Build completo validado, incluindo geração
de 49 páginas; 17 testes de isolamento, 19 de configuração local e uma integração
de leitura do ambiente TEST aprovados. Revisão independente sem apontamentos.
A conferência manual em DEV passou com Admin e conta somente visualizadora:
consulta permitida, campos e salvamento desabilitados sem edição. O vínculo
temporário autorizado foi removido após a conferência, preservando o perfil
original da conta sintética e os valores/versões da política.

## Alteração local validada, aguardando revisão humana — DAN-44

Na branch `codex/dan-44-retencao-auditoria`, o detalhe administrativo do usuário
classifica eventos `ADMIN` como indefinidos, vigentes ou expirados, reconstruindo
decisões prospectivas e retroativas já auditadas. Eventos e decisões compartilham
uma visão transacional consistente. Conteúdo e disponibilidade são preservados,
sem migration ou nova permissão. Consulta/exportação completas da DAN-43 seguem
pendentes. Contrato: [Auditoria](AUDITORIA.md#cálculo-na-leitura--dan-44).
Implementação local não representa integração, aprovação humana ou publicação.

Validação local concluída em 11/11/2026: 160 testes unitários/de componentes/
rotas, 17 integrações Docker/test, lint, typecheck e build:dev aprovados;
revisão independente de segurança sem apontamentos pendentes. A conferência
visual final em Configurações → Auditoria confirmou o texto de cálculo na
leitura e preservação/disponibilidade dos registros, com prazo Indefinido e
alcance Novos registros, sem salvar alterações. O impedimento anterior da
automação visual foi superado. Plano DAN-44 removido após encerrar a validação.

## Implementação local validada e aprovada — DAN-43

A branch `codex/DAN-43-interface-auditoria` acrescenta consulta administrativa
com filtros, comparação, detalhe técnico sanitizado e CSV. Consulta exclusiva
ADMIN, com a mesma permissão no detalhe e preservação dos expirados. XLSX foi
retirado desta entrega por decisão explícita em 12/11/2026. Sem migration,
dependência nova. Entrega e testes aprovados pelo usuário em 12/11/2026;
commit, integração e publicação autorizados. O resultado da finalização fica
registrado na DAN-43 no Linear. Contrato: [Auditoria](AUDITORIA.md#consulta-administrativa--dan-43).
Validação concluída em 12/11/2026: 76 testes relacionados, 3 integrações no
Docker/test, lint, typecheck e build:dev aprovados (51 páginas geradas).
Revisão independente sem apontamentos pendentes após corrigir paginação fora
do intervalo; teste de integração confirmou a falha antes da correção e passou
depois. A listagem também teve evidência RED/GREEN para não expor snapshots.

Conferência no Chrome com Admin de desenvolvimento: 56 eventos na lista,
filtro de 12/11/2026 retornando 2, detalhe antes/depois e visão técnica
sanitizada. CSV baixado com os mesmos 2 eventos, módulo ADMIN, período,
comparações, retenção e BOM conferidos. Nenhum dado manual foi alterado pela
consulta. Plano DAN-43 removido após a validação; revisão humana aprovada.

Impedimentos anteriores superados: arquivo gerado em `.next/dev/types`
regenerado pela inicialização normal do Next; erro de tipagem da comparação
corrigido; teste de interface passou após limpeza entre cenários e execução
em threads (houve timeout ao iniciar worker forks). O navegador mostrou aviso
de hidratação na tela de login por atributo `cz-shortcut-listen` externo ao
código da entrega; não foi alterado dentro desta issue.

## Entregas administrativas presentes na main

| Capacidade | Evidência e contrato |
| --- | --- |
| Reenvio auditado de notificações — DAN-56 | Commit `6c58a74`, migration `0030`; [Notificações](modulos/admin/NOTIFICACOES.md). A descrição anterior “sem commit” foi superada. |
| Reconciliação de Auth e banco — DAN-47 | Commit `726a043`, migrations `0027`–`0029`; [Reconciliação](modulos/admin/RECONCILIACAO_AUTH_BANCO.md). |
| Gestão da senha SMTP — DAN-53 | Commit `3632287`, migration `0026`; [Secrets](modulos/admin/SECRETS.md). Ativação por ambiente não inferida do código. |
| Redefinição administrativa — DAN-40 | Commit `633e818`; [Recuperação](autenticacao/RECUPERACAO_SENHA_TEMPORARIA.md). |
| Recuperação exclusiva do Admin — DAN-38 | Commit `0f9dcc1`; mesmo contrato de recuperação, com avisos obrigatórios na emissão. |
| Substituição do Admin — DAN-41 | Migrations `0023`–`0025`; [Substituição](autenticacao/SUBSTITUICAO_ADMIN.md). |
| Notificações internas, política de eventos e SMTP | Migrations `0016`, `0021` e `0022`; [Notificações](modulos/admin/NOTIFICACOES.md). |
| Usuários, perfis e central de pendências | Criação, consulta, e-mail, status, perfis e atendimento; [Administração](modulos/admin/README.md). |

Os registros anteriores descrevem validação local de DAN-38 e DAN-40 em
03/11/2026 e de DAN-41 em 30/10/2026, incluindo confirmações humanas com Auth
local. Esses resultados são históricos, não testes executados nesta curadoria.
Revisão, aprovações e resultados de finalização devem ser consultados nas issues.

## Ambiente publicado — registros históricos

- Uma publicação da `main` na Vercel foi registrada em 06/10/2026, em
  https://cifra-os.vercel.app, com testes de acesso público e bloqueio sem sessão.
- A [ADR-023](adrs/ADR-023-entrega-email-smtp.md) e o
  [changelog](CHANGELOG_DOCUMENTACAO.md) registram envio pela Vercel, ativação
  do cron a cada cinco minutos e conferência de não duplicação em 30/10/2026.
  Portanto, essa validação não permanece como tarefa futura da DAN-57.
- O SMTP das notificações é independente do SMTP do Supabase Auth. A validação
  do autocadastro não está comprovada por esse ensaio de notificações.
- O deployment atual e as configurações atuais de produção não foram consultados.

## Estado das migrations

O repositório contém migrations `0001` a `0030` em `prisma/migrations/`.
Essa sequência substitui o antigo inventário limitado à `0011`, sem afirmar
que todos os ambientes estejam atualizados.

| Evidência documental anterior | Limite da evidência |
| --- | --- |
| Aplicações em public registradas para `0010`/`0011` em 01/10, `0012`/`0013` em 02/10, `0014` em 06/10, `0015` em 07/10 e `0016`/`0017` em 09/10 | Registros históricos no changelog e contratos; não são uma consulta atual ao banco. |
| Aplicação de `0022` registrada em 29/10 na DAN-57 | Não extrapolar esse registro para declarar o estado individual das migrations anteriores sem conferir o histórico operacional. |
| Validação local documentada para entregas posteriores, incluindo `0026`–`0030` | Presença na main e validação local não comprovam aplicação em public. |

Antes de aplicar qualquer migration, seguir [Ambientes](AMBIENTES.md) e o
[checklist](modelos/CHECKLIST_APLICACAO_MIGRATIONS.md), conferindo o destino e
todas as migrations pendentes. Aprovação de testes e autorização de produção
são etapas separadas.

## Fundação técnica

Next.js full stack, Prisma 7 com adapter PostgreSQL, Supabase Auth, autorização
server-side, auditoria transacional e cache privado com TanStack Query.
Desenvolvimento manual usa Docker local em `dev`; integrações usam `test`.
O layout autenticado e a navegação dos módulos estão implementados; o Dashboard
mantém estados vazios onde ainda não há métricas reais.

## Cadastro público

Implementado:

- camada de serviço e persistência;
- HMAC-SHA-256 e rate limit;
- pendência operacional e auditoria;
- orquestração e gateway do Supabase Auth;
- rota `/auth/confirm` com `verifyOtp`;
- confirmação e recuperação idempotentes;
- bootstrap do usuário local por `getClaims`;
- formulário público em duas etapas com TanStack Form;
- Server Actions para consulta de CPF e envio final;
- token opaco autenticado entre as etapas, com validade de 15 minutos;
- resolução fechada do IP de origem para o rate limit;
- página genérica `/cadastro/verifique-seu-email`;
- páginas de acesso pendente, confirmação inválida e login funcional;
- testes unitários e de integração no schema `test`.

Os testes automatizados de orquestração do cadastro usam Auth simulado. Isso
não descreve os ensaios manuais de outros fluxos, como recuperação e substituição
do Admin, que possuem registros próprios de validação com Auth local.

Sem evidência consolidada de validação completa do cadastro neste snapshot:

- fluxo completo contra o Supabase Auth;
- configuração de Site URL, Redirect URLs, SMTP e template **Confirm signup**.

## Bootstrap do primeiro Admin

Concluído em 31/07/2026:

- o primeiro Admin já existe no Supabase Auth e na tabela local `usuarios`;
- nenhuma credencial, e-mail ou Auth ID é documentado;
- o comando npm, o entrypoint local e os módulos exclusivos foram removidos;
- o mecanismo CLI não deve ser utilizado novamente;
- novas contas e operações administrativas serão realizadas exclusivamente por
  dentro do sistema.

O dashboard, o layout e o cadastro de funcionários estão implementados.
A validação do autocadastro requer uma pessoa sintética com CPF e vínculo ativo
no ambiente local; não depende de uma implementação futura do RH.

## Autorização server-side

Implementado:

- carregamento do usuário pela infraestrutura de sessão existente;
- `requireAuthenticatedUser`, `requireAdmin`, `requirePermission`,
  `requirePermissionContext` e `hasPermission`;
- verificações de qualquer permissão e de todas as permissões;
- união e deduplicação das permissões de múltiplos perfis ativos;
- bloqueio de perfis inativos, usuários sem acesso e permissões ausentes;
- erros controlados sem exposição de dados internos;
- testes unitários e de integração no schema `test`;
- ausência de chamadas reais ao Supabase nos testes.

O módulo RH/DP passou a consumir esta fundação nos cadastros de Cargos e
Funcionários, e Licitações passou a consumi-la no cadastro de Clientes e na
consulta de Contratos. As rotas e Server Actions usam somente as permissões
específicas já existentes no catálogo.

## Licitações — Clientes

Implementado:

- rota privada `/licitacoes/clientes` e consulta privada em
  `/api/licitacoes/clientes`;
- busca por nome, filtro por status e paginação determinística;
- criação e edição exclusivamente em modal, com validação Zod;
- CNPJ numérico/alfanumérico com máscara, validação e unicidade, consulta CNPJá
  autorizada e nome automático editável protegido contra sobrescritas (DAN-74);
- migration `0017_cliente_cnpj` validada em `test` e aplicada em `public` em
  09/10/2026, após aprovação, com backup e conferência de preservação dos clientes;
- inativação e reativação com confirmação, sem exclusão física;
- concorrência otimista por `versao`;
- unicidade normalizada entre registros ativos e inativos;
- orientação para reativar o cadastro quando o nome pertence a Cliente inativo;
- autorização pelas permissões `licitacoes.clientes.*` existentes;
- auditoria na mesma transação da escrita;
- interface responsiva com loading, vazio, resultado vazio de filtros, erro e
  feedback das ações;
- testes unitários, de interface, de rota e de integração no schema `test`.

## Licitações — Contratos

Implementado:

- rota privada `/licitacoes/contratos` e consulta privada em
  `/api/licitacoes/contratos`;
- busca por código, nome fantasia ou identificação formal;
- filtros por status do registro, situação, Estado, Cliente, Gestor, Diretor,
  status de vigência e semáforo;
- paginação determinística com preservação dos filtros na URL;
- `nomeFantasia` como rótulo operacional principal e `contrato` como
  identificação formal complementar;
- tabela desktop com rolagem horizontal e cartões responsivos em viewports
  menores;
- página própria de detalhes de cada Contrato, organizada em identificação,
  responsáveis, prazos e vigência, informações financeiras, garantias e outras
  informações;
- projeção financeira do detalhe protegida no repository e novamente redigida
  no DTO da API para os quatro campos sensíveis;
- ações apresentadas conforme permissões efetivas e estado do registro;
- inativação e reativação disponíveis na listagem e nos detalhes, com
  confirmação explícita, feedback e atualização da consulta;
- autorização server-side específica para cada transição, lock transacional,
  concorrência por versão e auditoria de antes/depois;
- página própria de edição para Contratos ativos, com código imutável,
  formulário preenchido, mensagens de validação e conflito;
- formulário-base compartilhado entre criação e edição, com campos obrigatórios
  identificados, DatePicker padronizado, contenção de overflow e ações
  responsivas;
- edição não financeira protegida por `licitacoes.contratos.editar`; campos
  financeiros somente são enviados quando visíveis e editáveis, exigindo também
  `licitacoes.contratos.editar_valor` no backend;
- concorrência otimista por `versao`, validação de vínculos ativos e auditoria
  de antes/depois na mesma transação da atualização;
- página própria de criação com campos formais, operacionais, financeiros,
  responsáveis, prazos, garantias e outras informações;
- criação protegida conjuntamente por `licitacoes.contratos.criar` e
  `licitacoes.contratos.editar_valor`;
- criação e edição independentes de configuração de vigência;
- código ativo protegido por lock transacional, validação de associações ativas
  e auditoria gravada na mesma transação do Contrato;
- valor contratual selecionado e retornado somente quando o usuário possui
  `licitacoes.contratos.visualizar_valores`, com máscara e explicação na
  interface quando não autorizado;
- autorização server-side obrigatória por
  `licitacoes.contratos.visualizar`;
- estados de loading, erro, cadastro vazio e resultado vazio de filtros;
- classificação derivada de vigência calculada pelo domínio no backend, com
  status, dias restantes e semáforo integrados à tabela e aos cartões;
- filtros derivados aplicados antes da paginação, sem duplicar o cálculo no
  frontend;
- apresentação neutra para `NAO_INICIADO` e `VENCIDO`, mantendo `VENCIDO` em
  cinza e sem semáforo;
- exportação CSV de Contratos pelos filtros atuais, sem paginação, limitada a
  10.000 linhas e protegida conjuntamente pelas permissões de consulta e
  visualização de valores;
- testes unitários de service e repository, testes de rota e interface e teste
  de integração no schema `test`.

## Licitações — Garantias do Contrato (DAN-76)

Implementado e validado localmente: coleção exclusiva em `ContratoGarantia`,
com campos opcionais, identidade e ordem preservadas, inclusão/remoção e desfazer
antes de salvar. Valores e remoções de itens salvos têm autorização financeira
no backend; contrato, garantias e auditoria compartilham a transação e a versão.
Detalhe e CSV representam todos os itens. Migration `0020_contratos_garantias`
com validação em dev/test registrada após confirmação de zero contratos.
A situação atual de public e a conclusão da revisão humana devem ser conferidas
na issue; não foram verificadas nesta curadoria.

## Licitações — Auditoria

Implementado:

- página privada `/licitacoes/auditoria` e rota
  `/api/licitacoes/auditoria`;
- consulta limitada no backend ao módulo `LICITACOES`, com filtros por período,
  usuário, entidade, operação e Contrato;
- paginação, referências de filtro e detalhe anterior/posterior dos eventos;
- autorização obrigatória por `auditoria.visualizar_licitacoes`;
- redaction recursiva dos quatro campos financeiros em snapshots, payloads e
  diffs quando faltar `licitacoes.contratos.visualizar_valores`;
- estados de loading, vazio, erro e ausência de permissão;
- testes com nenhuma, uma e ambas as permissões e integração com eventos reais
  de Clientes, criação, edição, inativação e reativação de Contratos e
  eventos históricos de configuração de vigência.

## Licitações — Vigência fixa

Implementado em 09/10/2026:

- cálculo único no backend: 0–60 dias vermelho/A vencer, 61–90 amarelo/A vencer,
  acima de 90 verde/Regular, usando o dia civil de America/Sao_Paulo;
- preservados os estados neutros de não iniciado, vencido e datas incompletas;
- removidos configuração, drawer, endpoint, Server Actions e nível de alerta;
- migration `0019_vigencia_fixa` remove campo, tabela, enums e permissões exclusivos;
- auditorias históricas preservadas e cadastro independente de configuração;
- validação da migration no Docker local (`dev` e `test`) registrada; situação
  atual de public não consultada nesta curadoria.

## RH/DP — Cargos

Implementado:

- rota privada `/rh-dp/cargos`;
- busca por nome, filtro por status e paginação;
- criação e edição com validação Zod;
- inativação e reativação sem exclusão física;
- concorrência otimista por `versao`;
- unicidade normalizada no service com advisory lock transacional;
- preservação das movimentações já vinculadas durante a inativação;
- validação reutilizável que admite somente cargo ativo em novas movimentações;
- auditoria na mesma transação da escrita;
- interface responsiva com estados de carregamento, vazio e erro;
- testes unitários e de integração no schema `test`.

O schema atual não possui constraint de unicidade para o nome do cargo. A
migration `0004` não altera essa limitação; escritas externas ao service não têm
a mesma proteção e não são permitidas. O reforço dessa regra diretamente no
PostgreSQL fica como evolução de banco.

## RH/DP — Funcionários

Implementado:

- rota privada `/rh-dp/funcionarios`;
- busca por nome, CPF ou código, filtros e paginação;
- cadastro e edição da pessoa com CPF único e concorrência por `versao`;
- primeira admissão, edição do vínculo, desligamento e readmissão com novo
  código;
- movimentação inicial e alteração histórica de cargo e centro de custo;
- validação de Cargo e Contrato ativos quando informados;
- histórico completo de vínculos e movimentações;
- autorização com as permissões `rh.funcionarios.*` existentes;
- auditoria na mesma transação, sem detalhes pessoais sensíveis;
- interface responsiva com loading, vazio e erro;
- testes unitários e de integração no schema `test`.

O código do vínculo é imutável na interface e no service para preservar a regra
de não reutilização. Idade é derivada da data de nascimento e não é coluna.

## Administração — Configurações tipadas

Implementado:

- catálogo oficial definido em código, sem criação livre pela interface;
- tipos boolean, integer, decimal, string, enum e date;
- validação de tipo, limites e valor padrão ao registrar definições;
- persistência somente das sobrescritas na tabela `configuracoes`;
- fallback explícito para o padrão quando não existe sobrescrita;
- endpoint e página privados com cache HTTP `no-store`;
- autorização de leitura e permissão de alteração por definição;
- advisory lock por chave e concorrência otimista por `versao`;
- auditoria na mesma transação da criação ou atualização;
- estados de carregamento, erro, catálogo vazio e edição sem permissão;
- RLS habilitada sem policies de acesso pela Data API;
- testes unitários e de integração no schema `test`.

O catálogo publica as seis definições de Segurança: validade e tentativas de
senha temporária, timeout e duração máxima de sessão, tamanho mínimo e
complexidade da senha. Alterações exigem confirmação, autorização específica e
auditoria `ALTA`. O cadastro já consome a política de senha; a sessão captura os
limites vigentes e os aplica no backend. A infraestrutura de senha temporária
consome esse contrato, guarda somente HMAC, limita tentativas, revoga snapshots
de sessões na emissão e exige troca de senha após o primeiro acesso.

As migrations `0007_configuracoes_tipadas`, `0008_configuracoes_rls`,
`0009_configuracoes_seguranca` e `0010_senha_temporaria` estão aplicadas em
`test` e `public`.

## Administração — Auditoria administrativa

Implementado na ADM-016 / DAN-42: resumo controlado, projeções validadas de
before/after, proteção de secrets e contrato compartilhado de correlação,
consumidos pelas escritas administrativas existentes. Falhas de auditoria
propagam para rollback local. A migration `0011_auditoria_administrativa`
foi aplicada nos schemas `test` e `public`, preservando eventos antigos.
Consulta administrativa, retenção e integração de funcionalidades futuras
continuam nas respectivas issues. Detalhes em [Auditoria](AUDITORIA.md).

## Limitações e trabalho ainda não concluído

- Importação CSV e exportação de funcionários; decisões de layout e duplicidade em
  [Importação](modulos/rh/IMPORTACAO_FUNCIONARIOS.md).
- Integração do produtor de desligamento do RH à política de notificações.
- Validação completa do autocadastro com Auth e configuração de confirmação.
- Último login operacional (DAN-65): implementado na branch da issue, migration
  `0031` aplicada em `dev` e `test`; testes automatizados e validação manual local
  concluídos em 13/11/2026. Resultados dos testes locais aprovados pelo usuário
  nessa data, assim como a criação dos quatro commits locais.
  Publicação pendente de autorização específica.
- Métricas reais do Dashboard e visão de logs
  administrativos, conforme contratos e issues correspondentes.
- Unicidade do nome de Cargo no banco: a proteção atual está no service.

A persistência de pendências administrativas, a criação interna de usuários e
a entrega SMTP já existem; não devem reaparecer como infraestrutura por construir.
