# Notificações internas — ADM-028 / DAN-54

A central `/notificacoes` apresenta somente avisos do usuário com acesso
operacional autorizado ao ERP. O sino no cabeçalho abre essa central e conta
somente notificações `NOVA`. Cada aviso contém título, conteúdo em texto,
criticidade `NORMAL` ou `ALTA`, destinatário e datas de criação, leitura e
arquivamento. Essa classificação é metadado do aviso; a política dos produtores
e dos eventos pertence à DAN-55.

## Criação interna

`NotificacaoService.criar(input, context, transaction?)`, em
`src/modules/admin/notificacoes/notificacoes.service.ts`, é exclusivo do servidor.
O input contém `destinatarioId`, `titulo` (até 200 caracteres), `conteudo` (até
2000) e criticidade opcional, com padrão `NORMAL`. O estado inicial é `NOVA`.
O contexto exige `requestId` UUID gerado no servidor e `actorId` confiável ou
nulo. O produtor deve autorizar a operação de origem, resolver o destinatário
no servidor e fornecer texto sanitizado, sem senha, token, secret, erro bruto
ou payload do provedor. A validação de texto não substitui essa responsabilidade.

Não existe endpoint de emissão nem formulário para criar avisos. O contrato
pode receber `PrismaNotificacaoTransaction` construído com a transação existente
do produtor, mantendo operação de origem, aviso e auditoria consistentes. Sem
essa opção, o repository abre a transação da criação e auditoria. Configuração
de eventos, deduplicação por ocorrência, e-mail, novos canais e retry serão
entregues nas issues responsáveis; não há produtores de negócio nesta entrega.

## Consulta e operações do destinatário

O service exige `requireAuthenticatedUser` antes de consultar o repository.
A identidade vem da sessão validada, nunca de um ID de destinatário enviado
pelo navegador. A exceção de permissões do Admin não concede acesso a avisos
de outras pessoas. Conta inativa, sem acesso operacional ou em troca obrigatória
de senha não pode consultar, contar ou alterar avisos.

- `GET /api/notificacoes`: lista própria, filtro opcional `status` e `pagina`
  inteira positiva; páginas de 20 avisos, ordenadas por criação e ID decrescentes.
  Página além do total retorna a última disponível; lista vazia usa página 1.
- `GET /api/notificacoes/contador`: retorna `{ novas }` do próprio usuário.
- `POST /api/notificacoes/[id]`: aceita somente `{ acao: "LER" | "ARQUIVAR" }`.
  `NOVA → LIDA` registra a leitura; `LIDA → ARQUIVADA` registra o arquivamento.
  Arquivar uma `NOVA` é recusado com 409. ID inexistente ou de outro destinatário
  recebe a mesma resposta 404, sem revelar a existência do aviso.

Leitura repetida, arquivamento repetido e leitura posterior ao arquivamento
preservam o estado e suas datas, sem novo evento de auditoria. Não existe exclusão
ou retorno de estado. Filtros e corpo rejeitam propriedades desconhecidas.
As APIs retornam `Cache-Control: private, no-store`, correlação gerada no servidor
e mensagens de erro controladas, sem erros brutos.

## Persistência, concorrência e auditoria

`PrismaNotificacaoRepository` limita todas as consultas, contagens, locks e
alterações ao destinatário. A mutação bloqueia a linha com `FOR UPDATE`, consulta
o estado dentro da mesma transação e aplica somente a transição permitida.
Chamadas concorrentes não retrocedem o estado nem duplicam a auditoria de uma
transição. A listagem usa snapshot transacional para manter total e itens
consistentes, inclusive no ajuste de página.

Criação e mudanças de estado usam `writeAdminAudit` na mesma transação do aviso.
Falha de auditoria desfaz a escrita. Os snapshots guardam somente destinatário,
estado, criticidade e datas de leitura/arquivamento; título e conteúdo ficam fora
dos snapshots, resumos e logs técnicos. A criação registra `CRIACAO`; leitura e
arquivamento registram `ALTERACAO_STATUS`, com executor da sessão e correlação.

A migration aditiva `0016_notificacoes_internas` cria enums, tabela, FK restritiva
de destinatário, índices de consulta e constraint de coerência entre estado e
datas. Não altera registros existentes. A tabela tem RLS habilitada sem policies,
sem acesso direto aprovado pela Data API. Foi validada somente em `test`;
aplicação em `public` depende de autorização e do
[checklist operacional](../../modelos/CHECKLIST_APLICACAO_MIGRATIONS.md).

## Interface e validação manual

A central usa o `PageContainer`, o `Select` compartilhado, paginação e estados
de carregamento, vazio e erro. Conteúdo é exibido como texto, sem HTML fornecido
pelo produtor. Após uma ação, listagem e contador são consultados novamente.
O contador também atualiza ao recuperar o foco da janela; não há polling ou
garantia de atualização em tempo real. Falha de contagem é identificada no sino
sem apresentar zero como se a consulta tivesse funcionado. Atualizar na central
refaz as consultas.

Conferência manual: com duas contas autorizadas e avisos de teste criados pelo
contrato interno, verificar isolamento, leitura, arquivamento, contador,
paginação, teclado e tela pequena. Essa conferência visual/autenticada permanece
pendente; os testes automatizados cobrem service, APIs, interface, persistência,
concorrência, rollback e RLS no schema `test`.
