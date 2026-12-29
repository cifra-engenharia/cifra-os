# Notificações internas — ADM-028 / DAN-54

## Fonte da senha SMTP — DAN-53

A Administração pode cadastrar, substituir, revalidar e ativar explicitamente
a senha SMTP. O contrato está em [Gestão de secrets](SECRETS.md).
Antes da ativação, o envio preserva `NOTIFICACOES_SMTP_PASS`; depois, depende
exclusivamente da versão administrada, sem fallback. A variável antiga pode
ficar vazia após ativação. Host, conta, remetente e habilitação permanecem nas
variáveis existentes.

Cada tentativa lê a fonte e a revisão atual antes de iniciar. O registro de
início confere a revisão sob o lock da gestão: se houver troca, ativação ou
bloqueio concorrente, não consome tentativa nem chama SMTP. Reserva sem início
é recuperada pelo fluxo existente. Tentativas já iniciadas podem concluir com
a versão capturada. Falhas de acesso/criptografia ou credencial bloqueada
impedem novo envio; erros de destinatário/conteúdo não bloqueiam a senha.

## Central de notificações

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
Entrega de e-mail e retry estão descritos abaixo (DAN-57); tratamento manual de
falhas de envio pertence à DAN-56.
O autocadastro confirmado usa esse fluxo na transação de criação da conta.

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

A central usa o `PageContainer`, o `Select` compartilhado e estados de
carregamento, vazio e erro. Só há paginação quando a consulta tem mais de
uma página. Criticidade, horário e situação ficam junto ao título. **Marcar
como lida** dá lugar a **Arquivar** após a leitura. Avisos arquivados não
exibem essas ações. Conteúdo é exibido como texto, sem HTML fornecido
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

Os eventos do catálogo `eventos.catalog.ts` são
obrigatórios, usam criticidade `ALTA`, política versão 1 e exigem pendência após
falha definitiva de envio. Não existe controle para desativar evento ou canal.

| Tipo | ERP | E-mail | Avaliação administrativa |
| --- | --- | --- | --- |
| `ADMIN_RECUPERADO` | Próprio Admin recuperado | E-mail capturado desse Admin | Pendência após falha definitiva. |
| `CADASTRO_CONFIRMADO` | Gestores de perfis | Individual para os mesmos gestores | Pendência após falha definitiva. |
| `VINCULO_ENCERRADO_USUARIO_ATIVO` | Admin ativo elegível | Lista corporativa configurada | Pendência de acesso mesmo se o envio funcionar; também após falha definitiva. |

A recuperação não recebe senha, token, credencial ou texto livre. As mensagens
vêm de modelos fixos. O alerta de RH preserva o status da conta e agrupa pendências
por módulo `RH`, tipo, origem `EVENTO_NOTIFICACAO` e UUID do usuário afetado.
Ocorrências distintas criam avisos distintos e incrementam a pendência aberta.

### Autocadastro confirmado

`notificarCadastroConfirmado` registra o evento, os avisos e a fila junto com
a criação da conta. A migration `0045_aviso_cadastro_confirmado` permite esse
tipo e limita o registro a um evento por usuário. Não há disparo retroativo.
Os dois canais informam nome e e-mail e solicitam a liberação de acessos.
O botão do e-mail abre a atribuição de perfis do usuário após autorização.

Recebem o aviso o Admin e as contas regulares com ao menos um perfil ativo
que conceda `admin.usuarios.gerenciar_perfis`. A conta precisa estar ativa,
sem bloqueio técnico de e-mail ou troca obrigatória de senha. O servidor
confere novamente autorização e endereço antes de cada tentativa. Se houver
divergência, registra falha definitiva sem enviar. Avisos internos já
gravados permanecem na central do destinatário.

Sem endereço válido, o gestor ainda recebe o aviso interno. A auditoria do
evento registra `EMAIL_PARCIAL` quando só parte dos gestores tem endereço
válido e `SEM_DESTINATARIOS_EMAIL` quando nenhum envio é possível, inclusive
na ausência de gestores. O cadastro prossegue nesses casos.

Com o envio habilitado, após a confirmação da transação, a página
`/acesso-pendente` usa `after` do Next.js para iniciar as entregas assim que
responde ao navegador, inclusive quando redireciona para os portais. O servidor
processa até quatro mensagens em paralelo e busca as próximas conforme libera
capacidade. A tarefa se limita ao evento recém-criado e a entregas sem tentativa.
Cada mensagem tem uma reserva própria. O disparo e o agendador usam a mesma
trava curta no banco para reservar, iniciar e concluir entregas. A trava fica
livre durante a comunicação com o provedor de e-mail.

A página tem limite de 60 segundos. O processamento imediato usa até 40 segundos
de orçamento e deixa de admitir trabalho quando restam menos de 18 segundos.
Os registros de `notificacoes.cadastro` indicam horário, identificador do evento,
quantidade aceita e duração da rodada concluída. A aceitação pelo provedor
não comprova recebimento na caixa de entrada.

O agendador de cinco minutos continua recuperando entregas pendentes, inclusive
se a tarefa não começar, e respeita o prazo de nova tentativa de falhas temporárias.
Uma tentativa interrompida após o início não é repetida automaticamente.

### Contrato interno para recuperação do Admin e encerramento de vínculo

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
O contrato original da DAN-55 não cria estados SMTP ou reenvio. A DAN-57 acrescenta
a criação transacional de entregas, conforme a seção abaixo. A avaliação de
preferências opcionais existe como função pura testada com evento sintético;
não há tabela nem tela de preferências.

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

## Entrega de e-mail — ADM-030 / DAN-57

### Registro transacional e acionamento

Eventos novos criam uma `EntregaNotificacao` por destinatário `EMAIL` na mesma
transação de evento, avisos, pendências e auditoria. A unicidade de
`destinatario_id` impede entregas locais duplicadas. A política de retry é
congelada nessa criação, mesmo com o processamento desligado. Não há backfill:
eventos anteriores à implantação dessa criação, inclusive suas repetições,
continuam sem entregas. Eventos sem destinatários de e-mail não criam entregas.

`processarEvento(eventoId)`, de `entregas.runtime.ts`, oferece a tentativa imediata
somente no servidor. O produtor deve chamá-lo **após o commit**, inclusive quando
fornece sua própria transação a `registrar`. Falha de processamento não desfaz o
evento confirmado; a entrega persistida será recuperada pelo agendador. Não
iniciar tarefas sem aguardar o retorno nem depender de timers após a resposta.
As integrações produtoras de recuperação/RH continuam nas respectivas issues.

### Estados, concorrência e resultados incertos

Uma reserva global persistida serializa cron e chamadas imediatas. Cada entrega
recebe outra identificação exclusiva de execução. Ambas as reservas vencem em
60 segundos, calculados pelo relógio do banco; transações curtas verificam
titularidade e validade antes de registrar início ou resultado. Nenhuma transação
fica aberta enquanto o SMTP responde. Resultados atrasados não sobrescrevem uma
execução recuperada.

| Estado | Significado |
| --- | --- |
| `PENDENTE` | Aguardando primeira tentativa ou prazo do retry seguro. |
| `PROCESSANDO` | Reserva válida; tentativa pode ainda não ter começado. |
| `ENVIADA` | SMTP aceitou a mensagem; não comprova recebimento na caixa. |
| `FALHA` | Rejeição definitiva, tentativas esgotadas ou aceitação incerta. |
| `CANCELADA` | Estado reservado; sem ação de cancelamento nesta issue. |

O histórico da tentativa é confirmado **antes** de chamar o SMTP. Após expirar:

- reserva sem tentativa iniciada volta a `PENDENTE`, sem incrementar tentativas;
- tentativa iniciada passa a `FALHA`/`INTERROMPIDA`, exigindo conferência;
- timeout/desconexão sem rejeição explícita passa a `FALHA`/`INCERTA`;
- aceitação seguida de erro ao persistir deixa a tentativa em processamento até
  a recuperação classificá-la como `INTERROMPIDA`, sem reenvio automático.

Somente resposta SMTP negativa temporária (4xx) permite retry. Rejeição 5xx é
`DEFINITIVA`; limite atingido é `ESGOTADA`. O banco guarda apenas esses códigos,
estados, contadores e datas, nunca resposta textual, erro bruto ou credencial.
`ENVIADA` usa `ACEITA`. Message-ID estável auxilia rastreio, sem deduplicação
garantida pelo SMTP. Resultado, histórico, auditoria e pendência são gravados
juntos; falha em qualquer parte desfaz a conclusão inteira.

Falha definitiva, esgotada ou incerta cria pendência `ALTA` em `ADMIN`, tipo
`FALHA_ENTREGA_NOTIFICACAO`, origem `ENTREGA_NOTIFICACAO`, alvo e evento estáveis
iguais ao UUID da entrega. Não duplica a ocorrência. A DAN-56 acrescenta a
conferência e o reenvio manual descritos a seguir.

### Conferência e reenvio manual — DAN-56

A página `/administracao/notificacoes/entregas` consulta metadados operacionais,
com paginação de 20 itens e filtros por estado, resultado e destinatário. Página,
API e service exigem `admin.dashboard.visualizar` e `admin.notificacoes.reenviar`;
o Admin mantém sua exceção. O seed registra a nova permissão sem concedê-la aos
perfis regulares. A consulta não retorna título, conteúdo dos avisos, respostas
SMTP, secrets ou identidade Auth.

Endpoints:

- `GET /api/administracao/notificacoes/entregas`: lista paginada;
- `GET /api/administracao/notificacoes/entregas/[id]`: metadados, tentativas e autorizações;
- `POST /api/administracao/notificacoes/entregas/[id]/reenvios`: agenda uma tentativa.

O POST exige JSON e a origem pública configurada em `APP_URL`. Recebe `id` (UUID
da solicitação), `ultimaTentativa`, `confirmado: true`, `conferencia` (até 500
caracteres) e `aceitaRisco`. Executor e correlação vêm do servidor. Só uma entrega
de e-mail em `FALHA`, com a mesma última tentativa observada, pode ser agendada.
`INCERTA` e `INTERROMPIDA` exigem conferência não vazia e aceite explícito do risco
de duplicação. Registrar apenas a verificação, nunca credenciais ou conteúdo
pessoal. Conferência não comprova automaticamente o recebimento no provedor.

Cada autorização libera **uma tentativa**, preservando destinatário, mensagem,
UUID da entrega e aviso interno. O processador existente realiza o envio; o POST
não chama SMTP. Uma rejeição temporária nessa tentativa termina como `ESGOTADA`,
sem reiniciar o ciclo automático. Reserva sem início pode ser retomada; tentativa
iniciada sem resultado confirmado permanece `INTERROMPIDA`, exigindo nova decisão.
Falha no e-mail nunca desfaz o negócio concluído.

`reenvios_notificacao` preserva executor, número cumulativo, conferência, aceite,
correlação, data e resultado. Lock pela chave e lock da entrega serializam
solicitações; UUID e número por entrega são únicos, com no máximo uma autorização
aberta. Repetição com o mesmo conteúdo/executor retorna o registro anterior;
chave conflitante ou decisão desatualizada retorna 409. A tela preserva a mesma
solicitação após perda de resposta e invalida a confirmação quando a tentativa
ou o resultado observado mudam.

Autorização, agendamento e auditoria são transacionais. A conclusão atualiza
tentativa, autorização, entrega, auditoria e eventual pendência juntas. A política
automática continua limitada a três; `tentativasManuais` separa as tentativas
autorizadas do total cumulativo. Pendências seguem `pendenciaEmFalha`, sem duplicar
a ocorrência da entrega e sem resolução automática após sucesso.

A migration `0030_reenvios_notificacao` preserva registros existentes, acrescenta
o contador com zero e a tabela com RLS sem policies, e ajusta os limites do histórico.
Foi aplicada somente nos ambientes locais de desenvolvimento/teste nesta etapa.
Aplicação em `public`, commit e publicação continuam sujeitos às aprovações próprias.

Validação local de 10/11/2026: as 15 integrações de entregas passaram no banco
descartável `cifra_dan56_test`, schema `test`, no PostgreSQL Docker da porta 55322.
O banco anterior foi preservado. As fixtures respeitam a restrição de um Admin
ativo, trocando e restaurando o responsável dentro de transações, sem desativar
constraints. Como o catálogo atual exige pendência para todos os eventos, o caso
sem pendência foi simulado na leitura da política, mantendo a persistência real.

No schema `dev`, o agente conferiu a interface com perfil sintético contendo
somente entrada no módulo e reenvio: falha `INCERTA`, exigência de conferência e
aceite, autorização e agendamento. O processador, limitado à ocorrência fictícia,
usou adaptador SMTP local para Mailpit. A caixa recebeu uma mensagem e a entrega
ficou `ENVIADA`/`ACEITA`, com duas tentativas cumulativas e uma autorização.
O transporte de produção não foi alterado. Usuário e perfil da fixture foram
inativados após a conferência; histórico e aviso permaneceram disponíveis.

Para repetir a conferência, usar dados sintéticos no Docker: abrir **Administração
→ Entregas de notificações**, filtrar a falha e verificar suas tentativas; registrar
a conferência e confirmar uma tentativa; executar o processador local e conferir
resultado, histórico e mensagem no Mailpit. Resultado incerto exige avaliação
humana antes de qualquer nova autorização.

### Configuração e agendamento

As variáveis privadas estão em `.env.example`. Processamento desligado é o padrão
(`NOTIFICACOES_EMAIL_ATIVO=false`). Configuração habilitada incompleta ou inválida
falha fechada, sem envio. Não registrar credenciais na configuração administrativa
comum, URL do cron, logs ou comentários do Linear.

#### Servidor SMTP aprovado

A decisão final do usuário em 29/10/2026 mantém o servidor SMTP já configurado e
validado com envio e recebimento. Ela substitui as escolhas anteriores de
HostGator e Google/Gmail. Nenhum hostname privado, endereço ou credencial real
deve ser versionado para representar essa escolha.

`NOTIFICACOES_SMTP_HOST` é obrigatório, sem fallback para outro provedor. A
conexão continua na porta 465/TLS. `NOTIFICACOES_SMTP_USER` recebe a conta
autenticada e `NOTIFICACOES_SMTP_PASS`, a credencial privada aprovada pelo
provedor. Usar credencial exclusiva do aplicativo quando disponível. Conferir
cotas e remetentes permitidos antes de ativar o processamento contínuo.

`NOTIFICACOES_SMTP_FROM` é opcional: omitido, usa `SMTP_USER`. Quando explícito,
deve ser a conta ou remetente previamente autorizado pelo provedor. O sistema
valida o formato; a autorização externa desse remetente deve ser conferida pelo
responsável. Manter dados privados nas variáveis do ambiente, sem enviá-los por
chat ou Linear. Rotação/revogação da credencial exige atualizar essas variáveis
e repetir a conferência de conexão e envio.

#### Retry e processamento

`NOTIFICACOES_MAX_TENTATIVAS` aceita de 1 a 3 (padrão 3).
`NOTIFICACOES_RETRY_MINUTOS` aceita exatamente N-1 intervalos inteiros,
estritamente crescentes, entre 5 e 60 minutos (padrão `5,15`). Uma tentativa usa
intervalos vazios. Alterações valem somente para novas entregas; registros já
criados preservam a política. Números devem ser conferidos com os limites da conta
antes de habilitar produção.

O transporte Nodemailer usa porta 465, TLS com validação de certificado, sem pool,
debug ou logs SMTP. Cada mensagem contém um único destinatário, título e texto
congelados. O limite total de dez segundos destrói o socket
TLS, inclusive enquanto conecta. Não basta apenas abandonar uma Promise.

#### Template institucional

O modelo escolhido pelo usuário usa cabeçalho grafite, logo da CIFRA, botão
amarelo e texto alinhado à esquerda. A mensagem é multipart: texto simples
original e HTML com tabelas/estilos inline. O HTML escapa título e conteúdo,
preserva quebras de linha e destaca o texto após a primeira frase em um quadro
de orientação. Essa apresentação não altera o texto congelado no banco.

O botão “Acessar o CIFRA OS” usa `APP_URL`, validada antes de reservar entregas:
somente HTTP/HTTPS e sem credenciais na URL. O logo existente em
`public/images/logo-cifra-transparent.png` é lido na composição do transporte
e incorporado como PNG inline por CID; a mensagem não busca imagens externas.
Não há anexos fornecidos pelo evento, rastreamento de abertura ou scripts.
O rodapé contém apenas “Envio automático do CIFRA OS.”. Supabase Auth continua
com configuração e templates próprios. Em 29/10/2026, uma prévia autorizada foi
aceita pelo SMTP e o usuário confirmou recebimento e aparência corretos na sua
caixa de entrada. O texto de teste informou que nenhuma alteração de acesso foi
realizada. Essa confirmação não representa teste em todos os clientes de e-mail.

#### Rota de processamento

`POST /api/internal/notificacoes/processar` usa runtime Node.js, `maxDuration=25`,
e recebe somente `Authorization: Bearer <segredo privado>`. O segredo deve ter
32 a 256 caracteres aleatórios em alfabeto URL-safe (`A-Z`, `a-z`, `0-9`, `_`, `-`).
A comparação usa hashes de tamanho fixo e `timingSafeEqual`. Somente o pathname
exato dessa rota dispensa renovação de sessão no proxy; demais rotas continuam
no fluxo vigente. Não depende de sessão Supabase nem aceita corpo/query string.

A rota retorna somente contadores e correlação gerada no servidor, sempre com
`Cache-Control: private, no-store`: 401 para segredo inválido, 400 para parâmetros
ou corpo, 503 para configuração ausente/inválida ou falha operacional, 200 para
execução ou processamento desligado com segredo válido. Logs usam a projeção
sanitizada da DAN-59. Métodos diferentes de POST não iniciam processamento.

Falhas internas registram somente a etapa controlada (`configuracao`, `runtime`
ou `processamento`) e, quando disponível, um código técnico de lista fechada.
Mensagens brutas, caminhos, metadados do provedor e credenciais são descartados.
Esse diagnóstico permanece nos logs internos; o HTTP preserva apenas contadores
e correlação. Detalhes da projeção estão em [Auditoria](../../AUDITORIA.md).

Cada chamada processa sequencialmente até cinco entregas, contando recuperações,
com orçamento de admissão de 20 segundos. Não inicia envio sem tempo para os dez
segundos do SMTP e margem para persistência. O banco limita espera por lock e
duração das transações. A aquisição inicial da reserva global admite até dois
segundos para abrir a conexão; as demais transações preservam espera de 500 ms
e execução de 1,5 segundo. A espera inicial entra no orçamento de 20 segundos:
se consumir a margem, a execução não inicia outra entrega. A admissão exige
18 segundos restantes: preparação superior a dois segundos pode encerrar o lote
com HTTP 200 e todos os contadores zerados. Esse retorno, isoladamente, não
comprova recuperação de pendências; conferir a entrega e seu histórico no banco.

Em 30/10/2026, com autorização específica, o cron-job.org foi configurado e
ativado a cada cinco minutos: POST para
`https://cifra-os.vercel.app/api/internal/notificacoes/processar`, corpo vazio,
sem parâmetros, fuso `America/Sao_Paulo` e timeout de 30 segundos. O serviço
recebe somente o segredo da rota no cabeçalho Authorization. O histórico guarda
a resposta agregada; alertas extras de e-mail estão desativados. A
[FAQ do executor](https://cron-job.org/en/faq/) informa ausência de verificação
dos certificados HTTPS pelo serviço. Essa limitação foi apresentada antes da
autorização de cadastro do segredo e ativação.

A região padrão das funções do projeto na Vercel foi alterada de `iad1` para
`gru1`, próxima ao pooler Supabase configurado em `sa-east-1`, e aplicada por
redeploy do mesmo código. A configuração afeta todas as funções do projeto;
o plano Hobby admite uma região. Conferir o destino da **Function Invocation**
nos detalhes Request: a região de entrada da requisição não identifica onde a
função executou. Mudanças de região exigem novo deployment e autorização própria.

### Banco e validação operacional

A migration aditiva `0022_entregas_notificacao` cria entregas, tentativas e reserva
global, com FKs restritivas, índices, constraints e RLS sem policies. Aplicação
e integrações locais usam Supabase PostgreSQL Docker exclusivo da DAN-57, porta
`55457`, schemas `dev`/`test`, com dados sintéticos.

Em 29/10/2026, após autorização específica e dispensa explícita de backup pelo
usuário, a `0022` foi aplicada no `public` do Supabase de produção configurado.
Antes da execução, o histórico confirmou `0001`–`0021` aplicadas e somente a
`0022` pendente. O script protegido `prisma/deploy-public.ts`, sem alterações,
foi executado com `--approved-issue=DAN-57` em diretório temporário de execução,
com o mesmo schema/migrations e pooler de sessão do mesmo projeto. TLS,
certificado e hostname foram validados com a CA oficial do Supabase. O arquivo
`.env.local` original foi preservado e a configuração temporária foi removida.

A conferência posterior confirmou zero migrations pendentes, checksum da
`0022`, três tabelas com RLS sem policies, 13 constraints válidas, oito índices,
os dois enums e a reserva global inicializada. Não houve backfill, fixtures ou
envio de e-mail nessa operação. A dispensa de backup vale somente para essa
execução autorizada; não altera a regra geral. As validações posteriores da
Vercel e do agendador estão registradas abaixo.

O ensaio manual de 29/10/2026 usou um Admin fictício no Docker/schema `dev`, uma
ocorrência sintética de `ADMIN_RECUPERADO` e destinatário igual à própria conta
SMTP autorizada. O registro foi confirmado como `PENDENTE` em um processo Node;
outro processo executou o handler real da rota, que recusou chamada sem segredo
com 401 e confirmou a chamada autorizada com 200. A entrega ficou
`ENVIADA`/`ACEITA`, com uma tentativa, um histórico e uma auditoria de envio.
Repetir o evento e o processamento, inclusive em um terceiro processo, manteve
esses contadores e não enviou nova mensagem. O usuário confirmou o recebimento.
Com o Next em desenvolvimento na porta local `31058`, chamadas HTTP reais
também recusaram ausência de Bearer com 401 e responderam 200 com segredo válido;
duas chamadas autorizadas processaram zero entregas, preservando uma tentativa,
um histórico e uma auditoria. Não houve envio adicional nem credenciais nos logs.
Os registros sintéticos foram preservados para conferência. Nenhuma conta ou
sessão foi criada no Supabase Auth; o evento não recuperou acesso real.

Em 29/10/2026, após autorização específica, as variáveis foram cadastradas em
Production e o usuário decidiu manter `NOTIFICACOES_EMAIL_ATIVO=true` após o
teste. O deploy do commit `6a3b604` ficou Ready. Uma fixture explicitamente
marcada `[Teste]`, destinada à própria conta SMTP, foi persistida sem alterar
usuários, acesso ou credenciais. Duas chamadas manuais retornaram 503; a
conferência posterior manteve a entrega PENDENTE, com zero tentativas e sem
histórico de envio. O diagnóstico foi publicado no commit `93f0897`; uma nova
chamada retornou 503 com `stage=processamento` e código Prisma `P2028`, ainda
sem tentativa SMTP. Uma sondagem manual somente de leitura reproduziu o
vencimento da espera inicial de 500 ms; com dois segundos, a transação abriu
corretamente. O reparo `ae814dc`, reproduzido e validado no Docker local,
ampliou somente essa primeira espera. Publicado em Production, permitiu envio
manual aceito pelo SMTP e recebimento confirmado pelo usuário em 30/10/2026;
a repetição preservou uma tentativa, um histórico e uma auditoria.

Na observação do cron, outra ocorrência fictícia ficou `PENDENTE`, elegível pelo
relógio do banco e sem tentativa, mesmo após respostas HTTP 200 com contadores
zerados. O painel confirmou função encaminhada para Washington (`iad1`);
a identificação anterior de `gru1` não comprovava a região da função. A
reprodução local confirmou que preparação de 2.000 ms admite envio, mas
2.001 ms encerra antes de reservar ou iniciar a tentativa. Os tempos por etapa
em produção não foram medidos; a contribuição da distância permaneceu hipótese.

Após autorização, a região padrão foi salva como São Paulo e o mesmo `ae814dc`
foi republicado no deployment `Btb87koN6TpCffe3z5Dy3mGXQi52`, Ready em
30/10/2026. A primeira chamada agendada seguinte, às 10h50 de São Paulo, veio do
cron-job.org e executou em `gru1`, com duração de função de 1,78 segundo.
A mesma entrega pendente ficou `ENVIADA`/`ACEITA`, com uma tentativa, um
histórico e uma auditoria; o usuário confirmou recebimento. Não houve POST
manual de aquecimento, novo evento ou reset da entrega nessa mudança de região.
O ciclo seguinte, às 10h55, também veio do cron e executou em `gru1`, com HTTP
200 e duração de função de 1,21 segundo. A conferência posterior preservou uma
tentativa, um histórico e uma auditoria, sem novo envio. Esses dois ciclos
validam o ensaio controlado; não demonstram comportamento sob toda condição de
latência ou carga, nem medem se a infraestrutura estava fria.

Os eventos fictícios declaram que nenhuma recuperação de acesso, troca de senha
ou alteração de permissões ocorreu; registros e auditorias são preservados.
Production permanece com `NOTIFICACOES_EMAIL_ATIVO=true` por decisão explícita
do usuário. Testes automatizados permanecem restritos ao Docker local.
Publicação e migrations seguem suas autorizações próprias. O SMTP do Supabase
Auth é independente e não foi alterado. Para interromper o processamento,
desligue `NOTIFICACOES_EMAIL_ATIVO`; preserve registros e resultados incertos.

Conferência manual após autorização externa: criar ocorrência sintética via
produtor no servidor, confirmar destinatário congelado e uma entrega, chamar a
rota com segredo válido e observar `ENVIADA`/`ACEITA`; em seguida confirmar
recebimento na caixa. Repetir chamada não deve enviar de novo. Uma rejeição
controlada deve respeitar o prazo ou criar pendência; timeout deve exigir
conferência. Nunca usar eventos de recuperação reais como fixture de teste.

## Calendário

O [Calendário](../calendario/README.md) grava avisos diretamente na central interna dos destinatários em transação com a publicação, alteração relevante ou cancelamento. Não há entrega por e-mail nesses casos.
