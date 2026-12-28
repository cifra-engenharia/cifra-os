# Módulo Administrador

## Regressão DAN-62 — 16/11/2026

Validação local do módulo entregue aprovada pelo usuário em 16/11/2026; escopo,
resultados e limites no [relatório de regressão](../../relatorios/DAN-62-regressao-admin.md).
Não equivale à publicação ou aprovação de produção. DAN-48 arquivada, produtor
de desligamento RH e funcionalidades canceladas DAN-32/DAN-60 ficam fora desta
rodada por decisão do usuário. A correção autorizada da apresentação de acesso
negado preserva permissões; alcance e limites em
[Autorização por camada](AUTORIZACAO_POR_CAMADA.md#apresentação-de-acesso-negado--dan-62).
Os contratos abaixo permanecem vigentes.

Responsabilidades:

- visualizar usuários;
- ativar e inativar usuários;
- encaminhar o gerenciamento de perfis do usuário ao GTI;
- selecionar o perfil inicial no cadastro administrativo;
- configurar destinatários de alertas;
- visualizar auditoria administrativa;
- tratar alertas de vínculo empregatício encerrado com usuário ativo.

## Pendências administrativas

A DAN-47 acrescenta a conferência e reconciliação de alterações de e-mail e
substituições do Admin, exclusiva do Admin ativo. Provas de escrita no Auth,
bloqueios, tentativas e tratamento do legado estão no
[fluxo de reconciliação](RECONCILIACAO_AUTH_BANCO.md).

A base interna da ADM-019 registra ocorrências idempotentes, acompanha estados
e prioridades e preserva histórico e auditoria na mesma transação. Eventos
distintos são agrupados por módulo, tipo, origem e alvo estável. O UUID de evento
é estável e único no histórico; `requestId` recebe o `correlationId` da operação.
Reprocessar o evento não altera contador nem histórico, inclusive após encerramento.
Um evento novo após encerramento cria outro atendimento vinculado ao anterior.

`ABERTA` pode passar a `EM_ANALISE`, `RESOLVIDA` ou `CANCELADA`; `EM_ANALISE`
pode voltar a `ABERTA` ou encerrar. Estados encerrados permanecem preservados.
As prioridades são `BAIXA`, `MEDIA`, `ALTA` e `CRITICA`. A criação por produtor começa
com contador 1; recorrências preservam a primeira ocorrência registrada e não
retrocedem a última. A reabertura manual cria sucessor com contador zero e datas
de ocorrência vazias até o primeiro evento real, conforme decisão de 02/10/2026.

Consulta e histórico exigem `admin.pendencias.visualizar`; atualização exige
`admin.pendencias.resolver` no service, com executor obtido da autorização no
servidor e versão atual para impedir sobrescrita de uma edição concorrente.
`registrarOcorrencia` é contrato interno exclusivo do servidor: seus produtores
devem autorizar a operação de origem, fornecer executor confiável ou nulo e
descrição sanitizada, sem erro bruto, credenciais ou payload do provedor.

Locks transacionais por evento e agrupamento, unicidade parcial de atendimento
aberto e unicidade de evento protegem contra duplicações e perda de ocorrências.
Pendência, histórico e auditoria usam a mesma transação; falha na gravação desfaz
a mutação inteira. As tabelas são independentes do autocadastro e têm RLS sem
policies, sem leitura ou escrita direta aprovada pela Data API.
A central da ADM-020 / DAN-46 oferece filtros, paginação, detalhes, atribuição,
comentários, resolução e reabertura manual. Consulta exige `visualizar`; as ações
exigem `resolver`, sem concessão implícita entre permissões. Responsáveis devem
estar ativos e ter permissão efetiva de resolver, incluindo o Admin ativo.
Comentários são imutáveis e a descrição opcional da resolução não sobrescreve
a descrição original. Veja o [fluxo da central](CENTRAL_PENDENCIAS.md).

A migration `0013_central_pendencias` amplia o modelo existente sem remover dados.
Foi validada em `test` e aplicada em `public` em 02/10/2026, após autorização
explícita e backup lógico das 25 tabelas. A conferência preservou os 223 registros
anteriores e confirmou as novas colunas e RLS sem policies nas tabelas afetadas.

A migration aditiva `0012_pendencias_administrativas` foi validada em `test` e
aplicada em `public` em 02/10/2026, com autorização explícita e backup lógico das
23 tabelas existentes, incluindo o histórico de migrations. A conferência após
aplicação preservou os dados anteriores e confirmou RLS sem policies nas duas
tabelas novas. `migrate deploy` não exige shadow database; novas aplicações
seguem o [checklist operacional](../../modelos/CHECKLIST_APLICACAO_MIGRATIONS.md).

## Perfis

O gerenciamento da ADM-010 permite consultar, criar, editar, inativar e reativar
perfis, com confirmação do impacto nos usuários, versões e auditoria transacional.
A interface de gestão fica em **GTI → Perfis e Permissões**. Consulte
[Gerenciamento de perfis](PERFIS.md) para permissões, unicidade e concorrência.

## Usuários

A DAN-40 acrescenta **Redefinir senha** ao detalhe de outro usuário regular,
com permissão específica, confirmação e motivo opcional. Emissão, invalidação
anterior, troca obrigatória, sessões e auditoria são transacionais. A temporária
aparece uma vez, sem e-mail, e o status/perfis do alvo são preservados. Consulte
o [contrato de recuperação](../../autenticacao/RECUPERACAO_SENHA_TEMPORARIA.md#redefinição-administrativa--dan-40).

A DAN-38 oferece recuperação da conta Admin por outro usuário regular com a
permissão exclusiva `admin.usuarios.redefinir_senha_admin`, sem exigir acesso ao
dashboard administrativo ou à listagem de usuários. O próprio Admin não executa
esse fluxo. Emissão, auditoria, sessões e avisos obrigatórios são transacionais;
repetição da solicitação não recupera o segredo nem duplica avisos. Consulte
[Recuperação com senha temporária](../../autenticacao/RECUPERACAO_SENHA_TEMPORARIA.md#recuperação-exclusiva--dan-38).

A DAN-41 permite ao Admin atual preparar sua substituição por uma conta
administrativa separada. A candidatura só define senha e confirma posse; a troca
local, revogação de sessões e auditoria são atômicas. Consulte
[Substituição do Admin](../../autenticacao/SUBSTITUICAO_ADMIN.md) para retomada,
expiração, pendências e situação da validação local.

A ADM-008 oferece a ação **Alterar status** para contas `REGULAR`, com
confirmação e `admin.usuarios.alterar_status` no backend. Contas `ATIVO` ou
`AGUARDANDO_ACESSO` podem ficar `INATIVO`, com motivo opcional e escolha de
encerrar sessões do ERP. A reativação explícita resulta em `ATIVO` com perfil
ativo ou `AGUARDANDO_ACESSO` sem perfil ativo, conforme cálculo do servidor.
A conta Admin é protegida deste fluxo. Consulte o
[contrato de status](AUTORIZACAO_POR_CAMADA.md#alteração-de-status-do-usuário--adm-008)
e o [alcance do encerramento de sessões](../../autenticacao/BOOTSTRAP_E_SESSAO.md#5-usuário-inativado).

A ADM-009 permite adicionar e remover múltiplos perfis pela ação **Gerenciar
perfis** da listagem, com conferência do impacto e confirmação antes de gravar.
O primeiro perfil ativo libera o regular; remover o último leva a
`AGUARDANDO_ACESSO`. Usuários inativos não recebem novas atribuições e o Admin
preserva sua exceção. Veja o [contrato de autorização e persistência](AUTORIZACAO_POR_CAMADA.md#gerenciamento-dos-perfis-do-usuário--adm-009).

Em **Usuários → Detalhes**, a permissão `admin.usuarios.editar` permite
[vincular, trocar ou desvincular o funcionário](../../autenticacao/VINCULO_CADASTRO_FUNCIONARIO.md)
de uma conta regular. A rota é `PATCH /api/administracao/usuarios/[id]/funcionario`
e exige a versão atual e o campo `funcionarioId` (UUID ou `null` para remover).

A criação manual exige `admin.usuarios.criar` no backend. O Admin informa um
funcionário existente, e-mail do domínio `cifraengenharia.com.br` e um perfil
ativo opcional. Funcionário já vinculado e e-mail em uso são rejeitados.
Usuários criados são `REGULAR`: começam `ATIVO` com perfil ou
`AGUARDANDO_ACESSO` sem perfil. O Supabase Auth recebe uma senha interna
aleatória, e-mail confirmado e `app_metadata.funcionario_id`.

A senha temporária segue a política da ADM-012. Somente seu HMAC é persistido;
o texto aparece uma vez após a transação local registrar usuário, perfil,
credencial e auditoria. Uma falha local aciona exclusão definitiva da
identidade Auth. Se a exclusão falhar, uma auditoria técnica sanitizada com
`requestId` registra a inconsistência para reconciliação, sem credenciais ou
erros brutos do provedor. A credencial nunca é retornada em falhas.

A consulta administrativa de usuários exige
`admin.usuarios.visualizar` tanto na rota quanto na API. Ela permite combinar
filtros por nome/e-mail, status, tipo, perfil e funcionário, com paginação.
As ações exibidas são calculadas a partir das permissões efetivas; mutações
permanecem nas capacidades específicas do módulo.

O detalhe de um usuário é aberto em drawer lateral sem remover a listagem e
também exige `admin.usuarios.visualizar` no endpoint. Ele apresenta cadastro,
vínculo, status, tipo, perfis, permissões efetivas, situação da senha
temporária e histórico administrativo. Usuários inexistentes recebem resposta
controlada, sem expor informações internas.

A DAN-65 implementa `usuarios.ultimo_login`: somente o último instante em que
um login liberou acesso operacional, sem histórico nem importação do Auth.
Listagem e detalhe retornam o mesmo valor ISO ou nulo, sob as permissões atuais,
e exibem data/hora em pt-BR no fuso do navegador. Legado sem data mostra
“Indisponível”; erro de consulta permanece erro, não ausência de dado.
O registro e o tratamento de falhas estão no
[fluxo de login](../../autenticacao/FLUXO_LOGIN_SERVER_ACTION.md#último-login-operacional--dan-65).
A migration aditiva `0031_ultimo_login_usuario` foi aplicada somente nos schemas
locais `dev` e `test` em 13/11/2026, após autorização específica. A validação
manual local confirmou login, entrada temporária sem registro, registro após
troca obrigatória e preservação da data após recarga. Resultados dos testes locais
e criação dos quatro commits aprovados pelo usuário em 13/11/2026.
Publicação e aplicação em `public` continuam pendentes de autorização específica.

A visão operacional de logs da DAN-60 terá acesso exclusivo do Admin, validado
no backend, conforme aprovação de 29/09/2026. A fonte consultável dos eventos
sanitizados ainda está em avaliação; nenhum serviço foi selecionado.

O acesso é autorizado no servidor. A entrada geral do módulo requer
`admin.dashboard.visualizar`; a recuperação do Admin possui a entrada independente
descrita acima. Cada área administrativa exige a permissão específica correspondente.

## Alteração administrativa de e-mail — decisão aprovada em 28/09/2026

Contrato implementado na DAN-35 / ADM-007 em 06/10/2026:

- Admin ou usuário com `admin.usuarios.editar` pode alterar o e-mail de conta
  regular; a conta Admin fica fora deste fluxo.
- O novo e-mail deve ser válido, globalmente único e pertencer ao domínio
  corporativo `cifraengenharia.com.br`, seguindo a criação manual.
- Exibir endereço anterior e novo e exigir confirmação do responsável pela
  alteração. A troca é administrativa direta, sem links de confirmação nos
  endereços antigo e novo; não comprova posse da caixa pelo destinatário.
- Sincronizar Supabase Auth e banco local, com retry e idempotência. A escrita
  local e sua auditoria permanecem consistentes; falha parcial exige compensação
  somente quando o efeito da escrita anterior estiver comprovado (DAN-47).
- Encerrar os acessos existentes na aplicação e exigir novo login com o novo
  e-mail. A garantia é aplicada pelo backend; invalidação global de tokens no
  provedor não faz parte da garantia aprovada.
- Se a compensação falhar e a inconsistência persistir, registrar pendência
  crítica e bloquear o acesso da conta afetada e novas trocas de e-mail até
  reconciliação. Preservar estado suficiente para retomada sem duplicação.

Auditar e-mail anterior, novo, executor e resultado sem expor credenciais.
A reconciliação posterior pertence à DAN-47; este contrato não autoriza
alterar e-mail do Admin nem depende do card cadastral DAN-32, cancelado.

A ação **Alterar e-mail** da listagem exige `admin.usuarios.editar`. O endpoint
`GET /api/administracao/usuarios/[id]/email` apresenta endereço e versão atuais;
`PATCH` exige confirmação explícita, os dois endereços, versão e UUID da operação.
Executor e correlação vêm do servidor. A mesma chave só aceita o mesmo usuário,
executor e conteúdo. A interface preserva a chave em uma repetição; ao reabrir,
o executor original também pode recuperar uma operação interrompida.

`alteracoes_email_usuarios` guarda identidade Auth, executor, endereços, versão,
correlação, contadores e resultado. Um lock transacional por usuário serializa
a execução; índices únicos parciais reservam o usuário e o endereço enquanto
há operação aberta. Cada etapa persiste separadamente para sobreviver a uma
interrupção. O lock de execução dura até dez minutos; chamadas ao Auth têm
timeout de cinco segundos e cada etapa possui até três tentativas com espera
progressiva. Repetições preservam os contadores, sem reiniciar o limite. Desde
a DAN-47, somente rejeição explícita permite repetir escrita externa: timeout
exige prova pelo marcador persistido junto do e-mail no Auth.

O estado começa em `PREPARADA`. A retomada consulta o endereço real no Auth:
se já foi alterado, continua a escrita local sem repetir a troca. Sucesso grava
e-mail, versão, `CONCLUIDA`, auditoria e encerramento das sessões na mesma
transação. Falha local passa a `COMPENSANDO` antes de restaurar o endereço no
Auth; a restauração é conferida e resulta em `COMPENSADA`. Falha confirmada no
Auth mantém o endereço local e registra `FALHA_AUTH`. Resultado externo
desconhecido ou inconsistência persistente mantém o acesso fechado.
Se a consulta ao Auth falhar na retomada, não se envia compensação às cegas.
O bloqueio permanece até obter prova da escrita anterior. Operações legadas
sem marcador permanecem em investigação, conforme decisão da DAN-47.

`bloqueioTecnicoEmail` protege o acesso durante a operação e permanece ativo
em `INCONSISTENTE`, sem mudar o status cadastral. Nesse resultado, operação,
bloqueio, auditoria de alta criticidade e pendência `CRITICA` são gravados juntos.
O UUID da operação identifica o evento da pendência, impedindo duplicação. A
resolução da pendência na central não remove o bloqueio técnico; isso pertence
à reconciliação da DAN-47. Se o banco ficar indisponível, o estado intermediário
e o bloqueio já persistidos permanecem para retomada com a mesma chave.

A migration aditiva `0014_alteracao_email_usuario` foi validada em `test` e
aplicada em `public` em 06/10/2026, após autorização explícita. O Prisma confirmou
as 14 migrations em dia. A verificação conferiu coluna com default `false`,
constraints, índices e RLS sem policies na tabela nova, preservando os dados
existentes de `usuarios`. Foi criado backup local restrito da tabela afetada e
do histórico de migrations antes da aplicação.
Os testes locais usam Auth simulado; troca e novo login no Supabase real ainda
precisam de conta controlada em ambiente de teste.

## Notificações — decisão aprovada em 28/09/2026

A DAN-56 acrescenta consulta operacional e autorização de uma tentativa manual,
com permissão específica, conferência de resultados incertos e histórico
preservado. Consulte [Conferência e reenvio manual](NOTIFICACOES.md#conferência-e-reenvio-manual--dan-56).

A ADM-028 / DAN-54 entrega a central interna por destinatário, leitura,
arquivamento e contador de novos avisos no sino. O Admin também consulta somente
os próprios avisos. O contrato interno de criação e a auditoria transacional
estão descritos em [Notificações internas](NOTIFICACOES.md). A migration aditiva
`0016_notificacoes_internas` tem aplicação em `public` registrada em 09/10/2026
no histórico do projeto.

Política implementada pela DAN-55; SMTP e produtor de recuperação do Admin
implementados pelas DAN-57 e DAN-38. O produtor de RH permanece pendente:

| Evento | Destinatários e canais | Regra |
| --- | --- | --- |
| Recuperação do acesso do Admin realizada | O próprio Admin, no ERP e por e-mail | Aviso obrigatório e crítico, sem senha temporária, token ou credencial. |
| Vínculo encerrado com usuário ativo | Admin no ERP; lista configurada pelo Admin por e-mail | Aviso obrigatório e pendência para avaliar o acesso, mesmo que o envio funcione. |

Os avisos obrigatórios não podem ser desativados. Destinatários são congelados
na criação; novas tentativas preservam os destinatários originais. Após esgotar
as tentativas de envio, registrar pendência administrativa. Reprocessar a mesma
ocorrência não pode duplicar avisos ou pendências.

O encerramento do vínculo não inativa automaticamente o usuário: o Admin avalia
e decide, conforme [fluxo de alerta](ALERTA_FUNCIONARIO_INATIVO.md).

A DAN-54 entrega a base interna, a DAN-55 define a política, a DAN-57 entrega
e repete envios e a DAN-56 trata falhas e reenvio manual. A recuperação do Admin
(DAN-38) depende também da DAN-57. A entrega usa Nodemailer e o servidor SMTP
já configurado e validado pelo usuário, conforme decisão final de 29/10/2026.
O cron-job.org chama o processador a cada 5 minutos, mantendo pendências
no banco e resultados incertos para conferência, sem retry automático.
Detalhes e validações de produção estão na
[ADR-023](../../adrs/ADR-023-entrega-email-smtp.md).
A integração e atribuição do produtor do evento de RH continuam pendentes.

A DAN-55 implementa a política como contrato interno, com UUID idempotente,
destinatários congelados e avisos/pendência/auditoria na mesma transação. A
categoria Notificações configura somente a lista corporativa de RH, com edição
exclusiva do Admin. Canais obrigatórios permanecem ativos e lista ausente não
impede ERP e avaliação do acesso. Consulte o
[catálogo e contrato interno](NOTIFICACOES.md#catálogo-de-eventos--adm-029--dan-55).
A entrega externa é implementada pela DAN-57 e o produtor de recuperação pela
DAN-38. O evento de RH ainda precisa ser integrado ao desligamento.

## Configurações

As configurações administrativas usam um catálogo tipado e controlado pelo
código. A interface não cria chaves livremente: ela apresenta as definições
publicadas pelos módulos, aplica o valor padrão quando não existe sobrescrita e
autoriza cada alteração pela permissão declarada na própria definição.

Valores sobrescritos possuem controle de versão e são gravados na mesma
transação da auditoria. Tipos, limites, fluxo de consumo e persistência estão
descritos em [Configurações administrativas tipadas](CONFIGURACOES.md).

Secrets usam armazenamento separado, envelope criptográfico AES-256-GCM,
chave mestra externa e autorização explícita por consumidor interno no servidor.
Criação e auditoria protegida são transacionais, sem rota para revelar valores.
Consulte [Serviço criptográfico de secrets](SECRETS.md).
