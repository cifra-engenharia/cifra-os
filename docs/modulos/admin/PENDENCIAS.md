# Pendências administrativas — ADM-019 / DAN-45

A base operacional registra ações humanas necessárias e falhas técnicas em
`PendenciaAdministrativa`. Ela é independente de `CadastroPendente`, que atende
o autocadastro. A migration aditiva `0012_pendencias_administrativas` cria as
pendências e seu histórico, sem modificar registros existentes. Foi aplicada
somente no schema `test` nesta entrega. Aplicação em `public` exige o
[checklist operacional](../../modelos/CHECKLIST_APLICACAO_MIGRATIONS.md).

## Modelo e identidade

Cada pendência guarda módulo, tipo, origem, alvo estável, descrição operacional,
prioridade (`BAIXA`, `MEDIA`, `ALTA`, `CRITICA`), status, responsável opcional,
primeira/última ocorrência, contador e versão. Módulo, tipo e origem são códigos
técnicos em maiúsculas; o alvo é uma chave estável sem credenciais ou dados
pessoais livres. Essas quatro informações formam a identidade do agrupamento
e permanecem imutáveis durante o atendimento.

O identificador de evento é um UUID estável fornecido pelo produtor. Ele é
globalmente único no histórico: o produtor deve preservar o UUID ao repetir o
mesmo evento e criar outro para uma ocorrência distinta. `requestId` recebe o
`correlationId` da operação, seguindo a ADM-032; correlação não deduplica eventos.
Reprocessar um evento retorna sua pendência atual sem escrita, incremento,
histórico ou auditoria adicionais, inclusive após encerramento. Reutilizar um
evento para outra identidade gera erro controlado.

O contador começa em 1 e contabiliza eventos distintos daquele atendimento.
Nova ocorrência preserva status, prioridade, responsável e descrição do
atendimento. Sua descrição própria permanece no histórico. A primeira ocorrência
registrada permanece fixa; a última é o maior instante recebido. Um evento
atrasado não retrocede essas datas e preserva seu instante original no histórico.

## Estados e atualizações

| Estado atual | Destinos permitidos |
| --- | --- |
| `ABERTA` | `EM_ANALISE`, `RESOLVIDA`, `CANCELADA` |
| `EM_ANALISE` | `ABERTA`, `RESOLVIDA`, `CANCELADA` |
| `RESOLVIDA` | Nenhum |
| `CANCELADA` | Nenhum |

Atendimentos abertos permitem alterar status, prioridade e descrição, informando
a versão atual. Alteração concorrente com versão antiga recebe
`PENDENCIA_CONFLITO_VERSAO`; o chamador deve consultar novamente e decidir a
alteração com os dados atuais. Uma atualização sem diferença não grava evento.
Atendimentos encerrados permanecem preservados, inclusive seus campos de negócio.

Um evento novo depois do encerramento cria outra pendência `ABERTA`, com contador
1 e `anteriorId` apontando para o atendimento encerrado. Cada atendimento pode
ter somente um sucessor, formando uma cadeia de atendimentos da mesma identidade.
Não se reabre nem modifica o atendimento anterior.

O campo de responsável suporta um usuário local opcional na criação. O fluxo de
atribuição, comentários e interface pertence à ADM-020 / DAN-46. Não existem
endpoints ou telas novos nesta entrega, nem notificações ou produtores conectados.

## Services, autorização e persistência

`src/modules/admin/pendencias/runtime.ts` conecta o service ao repository Prisma
e aos helpers de autorização vigentes. `consultar` e `historico` exigem
`admin.pendencias.visualizar`; `atualizar` exige `admin.pendencias.resolver` na
fronteira do service. O executor da atualização vem da autorização no servidor,
nunca do payload. A exceção do Admin ativo segue a autorização existente.

`registrarOcorrencia` é um contrato interno exclusivo do servidor para produtores
já autorizados na operação de origem, inclusive processos técnicos sem sessão.
Ele recebe `actorId` confiável ou nulo e a correlação obrigatória. Não pode ser
exposto como endpoint público nem aceitar executor enviado pelo cliente. Futuros
produtores devem realizar sua autorização backend antes de chamá-lo, propagar a
correlação da entrada e fornecer descrição operacional sanitizada. Nunca passar
erro bruto, resposta do provedor, senha, token, secret, chave, sessão ou payload
inteiro. A validação rejeita campos extras e padrões comuns de credenciais em
descrições; essa proteção adicional não substitui a sanitização pelo produtor.

O repository executa pendência, histórico e `writeAdminAudit` na mesma transação
`ReadCommitted`. Falha de histórico ou auditoria propaga e desfaz toda a mutação.
Os registros de histórico guardam ação, versão, executor, correlação,
before/after e, nas ocorrências, evento, instante e descrição. Não há operação
de alteração ou exclusão desse histórico no service. FKs restritivas protegem o
atendimento e seus vínculos contra exclusão enquanto referenciados.

Locks transacionais seguem a ordem evento → agrupamento nas ocorrências.
Atualizações usam o mesmo lock de agrupamento e releem o atendimento depois de
obtê-lo. Assim, encerramento e recorrência possuem uma ordem consistente. Se a
ocorrência vencer a disputa, a atualização com versão antiga é rejeitada; se o
encerramento vencer, o evento novo abre o sucessor. A cabeça da cadeia é encontrada
pelo vínculo de sucessão, sem depender de desempate por data de criação.

A migration mantém unicidade parcial de atendimento aberto (`ABERTA` ou
`EM_ANALISE`) para cada identidade, unicidade global de evento e unicidade de
versão por atendimento. Também valida contador positivo, coerência das datas e
campos obrigatórios do histórico de ocorrência. As duas tabelas têm RLS habilitada
sem policies; nenhuma leitura ou escrita direta pela Data API está aprovada.

## Auditoria e validação

Auditoria projeta somente status, prioridade, responsável, vínculo anterior,
datas e contador. Descrição, alvo, códigos de origem e identificador de evento
permanecem fora dos snapshots de auditoria. Resumos continuam controlados pelo
helper; textos operacionais não são enviados a logs. A versão da auditoria liga
a mutação ao histórico correspondente. Prioridade `CRITICA` usa criticidade
de auditoria `ALTA`. Uma mudança somente de descrição é auditada com a nova
versão; o conteúdo anterior/novo pode ser conferido no histórico autorizado.

Testes unitários e integração em `test` cobrem criação, prioridades, transições,
autorização, entradas inválidas, reprocessamento, eventos atrasados, sucessão,
separação das identidades, concorrência, proteção do histórico e rollback por
falha da auditoria. Revisão manual sugerida: consultar a cadeia e seus snapshots
no banco de teste após uma sequência de análise, alteração de prioridade,
encerramento e nova ocorrência. A interface permanece na DAN-46.
