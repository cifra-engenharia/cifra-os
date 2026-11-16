# Central de pendências — ADM-020 / DAN-46

Em `/administracao/pendencias`, filtre por status, prioridade, módulo e responsável.
A listagem tem 20 itens por página; os filtros ficam na URL. O painel lateral
apresenta descrição, ocorrências, responsável, resolução e histórico. Fechá-lo
preserva a consulta. Os vínculos permitem consultar atendimento anterior e sucessor.

O Admin ativo também dispõe de **Conferência de contas**, para detectar e retomar
operações interrompidas de e-mail e substituição do Admin. A permissão de resolver
pendências não concede essa ação. Resolver manualmente continua sem desbloquear
contas ou candidaturas. Consulte [Reconciliação de Auth e banco](RECONCILIACAO_AUTH_BANCO.md).

## Acesso e atendimento

| Permissão | Operações |
| --- | --- |
| `admin.pendencias.visualizar` | Listar, filtrar, detalhar e consultar histórico. |
| `admin.pendencias.resolver` | Consultar responsáveis elegíveis, atribuir, comentar, resolver e reabrir. |

O Admin ativo mantém a exceção existente. Uma permissão não concede a outra;
escrita sem consulta retorna somente identificador e versão. Backend autoriza
as operações independentemente da interface; executor vem da sessão e a
correlação é gerada no servidor. POST exige JSON e mesma origem.
Desde a correção DAN-62, a origem é comparada com a URL pública configurada
em `APP_URL`, inclusive atrás do gateway local. URL interna do Next e
`x-forwarded-host` não definem a origem permitida; origem ausente é recusada.

Responsáveis elegíveis são usuários ativos com permissão de resolver em perfil
ativo, ou o Admin ativo. A consulta retorna somente identificador e nome de
exibição (e-mail quando não há funcionário). A elegibilidade é revalidada na
transação de atribuição; é possível remover o responsável. O filtro de consulta
inclui também responsáveis já atribuídos que se tornaram inelegíveis.

Comentários ficam no histórico com conteúdo, autor e data, sem edição ou exclusão.
O identificador do autor permanece como snapshot mesmo se o usuário for removido.
A resolução aceita descrição opcional em campo próprio. Atendimentos encerrados
não aceitam comentários ou atribuições: reabra um sucessor para continuar.

Cada ação exige a versão consultada. Em conflito, a interface mantém o texto
digitado e pede atualização dos detalhes; o usuário confere antes de reenviar.
Alteração, histórico e auditoria pertencem à mesma transação. Falhas desfazem
toda a mutação. Comentários e textos operacionais não entram em logs técnicos
nem na projeção de auditoria; permanecem no histórico operacional autorizado.

## Reabertura e ocorrências

A reabertura preserva `RESOLVIDA`/`CANCELADA` e cria outro atendimento `ABERTA`,
ligado por `anteriorId`, com a mesma identidade, descrição e prioridade. O novo
atendimento não herda responsável nem descrição de resolução.

Decisão aprovada em 02/10/2026: o sucessor manual começa com contador **zero**.
Primeira e última ocorrência ficam vazias; a ação humana tem autor e data no
evento `REABERTURA`, sem UUID fictício de produtor. O primeiro evento real define
as datas e leva o contador a 1. A versão começa em 1 e aumenta em cada mutação;
ela não é o contador de ocorrências.

O lock de agrupamento e a unicidade de `anteriorId` impedem ramificações, inclusive
em disputa entre reabertura e produtor. Se já existe sucessor, a API retorna 409
com seu identificador e a tela oferece sua consulta. Reabrir repetidamente um
antecessor não cria outro sucessor. Eventos antigos continuam idempotentes.

## Persistência e aplicação

`0013_central_pendencias` adiciona ações de histórico, conteúdo de comentário,
snapshot do autor e descrição de resolução. Ajusta as constraints para permitir
zero apenas em sucessores sem datas de ocorrência; registros anteriores são
preservados. As tabelas mantêm RLS sem policies e não são expostas pela Data API.

A migration foi validada em `test` e aplicada em `public` em 02/10/2026, com
autorização explícita, seguindo o
[checklist operacional](../../modelos/CHECKLIST_APLICACAO_MIGRATIONS.md).
O backup lógico das 25 tabelas foi salvo fora do repositório. A comparação
dos dados anteriores confirmou os 223 registros preservados, incluindo o
histórico anterior de migrations; as novas colunas e RLS sem policies foram
conferidas. `migrate deploy` não usa shadow database e não executa seed.
Não existe formulário de criação inicial: produtores usam
`registrarOcorrencia`. Reconciliação Auth, notificações e novos produtores seguem
fora desta entrega.
