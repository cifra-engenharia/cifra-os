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
de eventos e deduplicação por ocorrência estão descritas abaixo (DAN-55).
Entrega de e-mail e retry pertencem à DAN-57; falhas de envio, à DAN-56.
Os produtores de negócio continuam fora dessas bases internas.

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

## Catálogo de eventos — ADM-029 / DAN-55

O catálogo `eventos.catalog.ts` publica somente dois eventos. Ambos são
obrigatórios, usam criticidade `ALTA`, política versão 1 e exigem pendência após
falha definitiva de envio. Não existe controle para desativar evento ou canal.

| Tipo | ERP | E-mail | Avaliação administrativa |
| --- | --- | --- | --- |
| `ADMIN_RECUPERADO` | Próprio Admin recuperado | E-mail capturado desse Admin | Pendência após falha definitiva. |
| `VINCULO_ENCERRADO_USUARIO_ATIVO` | Admin ativo elegível | Lista corporativa configurada | Pendência de acesso mesmo se o envio funcionar; também após falha definitiva. |

A recuperação não recebe senha, token, credencial ou texto livre. As mensagens
vêm de modelos fixos. O alerta de RH preserva o status da conta e agrupa pendências
por módulo `RH`, tipo, origem `EVENTO_NOTIFICACAO` e UUID do usuário afetado.
Ocorrências distintas criam avisos distintos e incrementam a pendência aberta.

### Contrato interno para os futuros produtores

`createEventoNotificacaoRuntime().registrar(input, context, transaction?)` é
exclusivo do servidor. O produtor **autoriza a operação de origem** e fornece:

```ts
{
  eventoId: string; // UUID estável da ocorrência; preservar na repetição
  tipo: "ADMIN_RECUPERADO" | "VINCULO_ENCERRADO_USUARIO_ATIVO";
  alvoId: string; // UUID do Admin recuperado ou do usuário com vínculo encerrado
  ocorridoEm: Date;
}
// contexto confiável: { actorId: UUID | null, requestId: UUID }
```

Inputs e contexto rejeitam propriedades desconhecidas. Não há endpoint público
de emissão, destinatário fornecido pelo navegador, payload de RH ou credencial.
Para recuperação, o alvo deve ser o Admin ativo elegível. No alerta de RH, o alvo
deve ser regular ativo; o produtor confirma o encerramento do vínculo. Admin
elegível é `ADMIN`/`ATIVO`, sem bloqueio técnico de e-mail. Troca obrigatória de
senha não impede a emissão interna, inclusive após a recuperação com senha
temporária; a consulta do aviso continua sujeita ao acesso operacional vigente.
Ausência de Admin elegível gera erro controlado e nenhuma escrita.

O serviço usa `PrismaEventoNotificacaoRepository` e pode receber
`PrismaEventoNotificacaoTransaction` construído com a transação do produtor e
os serviços existentes de avisos e pendências. Assim, a operação de origem pode
participar da mesma transação. Sem esse argumento, abre sua própria transação.
As integrações produtoras de recuperação e RH **não estão implementadas** aqui;
a atribuição da integração de RH permanece uma decisão pendente.

### Congelamento e repetição

`eventos_notificacao` guarda tipo, alvo, data, executor/correlação, política,
mensagens fixas, situação da configuração e vínculo com a pendência.
`destinatarios_evento_notificacao` guarda canal, identidade ERP quando aplicável,
endereço capturado e vínculo com o aviso interno. A lista de e-mails de RH não
exige que cada endereço tenha usuário no ERP.

Um advisory lock por UUID e a chave primária serializam a ocorrência. Repetição
do mesmo tipo/alvo retorna o registro anterior sem resolver Admin, e-mail ou
configuração novamente, inclusive depois de mudanças ou encerramento da
pendência. A mesma chave para outro tipo/alvo gera `EVENTO_CONFLITANTE`.
Ocorrência, destinatários, avisos, pendência, histórico e auditoria ficam na mesma
transação. Falha em qualquer gravação propaga erro e desfaz tudo.

Lista ausente/vazia registra `SEM_DESTINATARIOS_EMAIL`: cria ERP e avaliação de
acesso normalmente, sem e-mail substituto. Configuração posterior vale somente
para ocorrências novas. Valores persistidos inválidos geram erro controlado.

`consultarParaEntrega(eventoId)` retorna exclusivamente o registro congelado,
ou `null` se inexistente. A DAN-57 deve consumir esses destinatários, respeitar
`pendenciaEmFalha = true` e encaminhar falhas definitivas ao fluxo da DAN-56.
Esta issue não cria entrega, estados SMTP, tentativas ou reenvio. A avaliação de
preferências opcionais existe como função pura testada com evento sintético;
nenhum terceiro evento, tabela ou tela de preferências foi publicado.

A migration aditiva `0021_eventos_notificacao` tem FKs restritivas, constraints de
política/canal, unicidade dos destinatários e RLS sem policies nas duas tabelas.
Foi aplicada e validada nos schemas `dev` e `test` de um Docker local exclusivo
da DAN-55, sem dados reais. Não altera dados existentes. Aplicação em `public` exige aprovação específica e
o checklist operacional; nenhuma aplicação em `public` integra esta entrega.

Conferência manual: em `dev`, abrir Configurações → Notificações, conferir a
matriz fixa e salvar endereços corporativos separados por linha ou ponto e
vírgula. Conferir normalização, versão, lista vazia e rejeição de e-mail externo.
Um regular com consulta vê o campo desabilitado; a chamada direta à ação também
é recusada. Ocorrências fictícias pelo contrato interno devem preservar os
destinatários após mudança da lista e manter conta regular ativa com pendência.
