# Auditoria

Em [Endereços](modulos/gti/ENDERECOS.md), os eventos de GTI usam a entidade `ENDERECO`. A gravação inclui correlação, versão, executor, valores e campos alterados na transação da unidade. O histórico administrativo mostra a ação, a data, o executor, a conta incorporada quando houver e os nomes dos campos alterados. A carga local registra `IMPORTAR` como operação do sistema.

Quando uma ação é feita durante uma incorporação, o executor continua em `usuario_id`. O ID e o e-mail da conta incorporada ficam em campos próprios, e o histórico que já contém a ação mostra as duas identidades. [Incorporação de usuários](autenticacao/INCORPORACAO_DE_USUARIOS.md).

## Contrato administrativo — ADM-016 / DAN-42

A auditoria administrativa reutiliza `Auditoria`. Novos eventos registram
executor (`usuario_id`, nulo quando ainda não há executor autenticado), entidade,
ação, data/hora, `resumo`, before/after, campos alterados e correlação em
`request_id`. Resumos são gerados por nomes controlados de entidade e ação;
nunca contêm texto de requisição, mensagens do provedor ou credenciais.

Repositories usam `writeAdminAudit` de `src/core/audit/admin-audit.ts` com o
mesmo `Prisma.TransactionClient` da mutação. O helper não abre outra transação
e não absorve falhas de persistência. Falha na validação ou gravação da auditoria
desfaz a mutação local inteira. Supabase Auth permanece fora dessa transação;
sua compensação pertence ao fluxo responsável.

Before/after são projeções de campos permitidos por entidade. Campos não
previstos são descartados, inclusive objetos aninhados, senhas permanentes ou
temporárias, tokens, secrets, HMACs, chaves e material criptográfico. Campos
permitidos são validados por tipo; entradas inválidas geram erro controlado sem
o valor recebido. Não passar registros completos, payloads HTTP ou respostas
do Auth. `CONFIGURACAO.valor` recebe somente o escalar de negócio já validado
pelo catálogo, que exclui valores secretos. Para `SECRET`, before e after são
sempre a string `[PROTEGIDO]`, inclusive em criação; o conteúdo nunca é lido
pelo helper. Ausência de snapshot em outros eventos permanece nula.

O contrato cobre usuários (incluindo e-mail/status/perfis), perfis, permissões,
senha, Admin, configurações, secrets, notificações e pendências. A criação
manual, configurações, eventos da senha temporária e auditoria do usuário no
bootstrap já o consomem. Funcionalidades futuras devem integrá-lo em suas
próprias issues, ampliando somente as projeções explicitamente necessárias;
este contrato não implementa seus fluxos ou políticas.

A base de pendências administrativas da ADM-019 também usa esse contrato na
mesma transação do atendimento e de seu histórico. Os snapshots de
`PENDENCIA_ADMINISTRATIVA` incluem status, prioridade, responsável, atendimento
anterior, datas e contador; texto de descrição, alvo e dados do produtor ficam
fora da auditoria. A versão liga o evento ao histórico operacional autorizado.
Recorrências usam ação `ATUALIZACAO`; prioridade `CRITICA` usa criticidade `ALTA`.
Detalhes estão em [Pendências administrativas](modulos/admin/README.md#pendências-administrativas).

Eventos de senha incluem seus estados anterior/novo e a correlação compartilhada
da operação. Na emissão administrativa, o executor é o responsável; na troca
obrigatória é o usuário autenticado. No consumo anterior à autenticação,
`usuario_id` permanece nulo e `usuarioAlvoId` identifica o alvo. Chamadores
propagam o identificador da entrada; consumidores internos existentes sem
contexto recebem um UUID gerado por operação, nunca um valor derivado da senha.

Notificações internas (ADM-028 / DAN-54) registram criação e alteração de estado
na mesma transação do aviso, com destinatário, status, criticidade e datas nos
snapshots. Título e conteúdo não entram na auditoria nem nos logs. Repetir uma
leitura ou arquivamento não gera evento duplicado. O isolamento e as transições
estão em [Notificações internas](modulos/admin/NOTIFICACOES.md).

Reenvios manuais (DAN-56) usam `REENVIO_NOTIFICACAO`: a autorização registra
`REENVIO`/`AGENDADA`; a conclusão registra `ENVIO` ou `FALHA`, mantendo o executor
que autorizou e a correlação original. A projeção inclui entrega, destinatário,
canal, número, resultado, aceite do risco e indicação de conferência registrada.
O texto da conferência fica apenas no histórico operacional autorizado, nunca
nos snapshots ou logs. Ambas as gravações usam a transação da respectiva etapa.
O contador de `ENTREGA_NOTIFICACAO` é cumulativo e admite tentativas manuais além
das três automáticas, preservando todos os eventos anteriores.

A migration aditiva `0011_auditoria_administrativa` adiciona resumo opcional e
índice de `request_id`. Não modifica eventos antigos, não preenche resumos
inventados e não muda RLS ou permissões. Foi aplicada em `test` e, com
autorização explícita em 01/10/2026, em `public`. A aplicação em `public`
incluiu a predecessora pendente `0010_senha_temporaria`, após backup lógico
das tabelas afetadas e do histórico de migrations. Os 33 eventos de auditoria
existentes permaneceram intactos. Novas aplicações seguem o
[checklist operacional](modelos/CHECKLIST_APLICACAO_MIGRATIONS.md).

A alteração de status da ADM-008 usa `ALTERACAO_STATUS` com status anterior e
novo, versão, executor e correlação. Na inativação, a projeção de `USUARIO`
também permite `motivo` opcional, validado em até 500 caracteres, e
`sessoesEncerradas` booleano. Esses campos ficam no snapshot de auditoria;
texto do motivo não entra em resumo ou logs. Status e encerramento opcional
dos snapshots de sessão são desfeitos se a auditoria falhar.

## Política de dados em logs

O logger server-side de `src/modules/admin/logging.ts` emite um objeto JSON por
linha em stdout (`console.info`), incluindo data/hora UTC, evento
`admin.operation`, operação, resultado, nível, `correlationId` e status HTTP
quando disponível. PostgreSQL transacional não é repositório principal desses
logs. Coleta, retenção e fonte consultável da futura tela permanecem na DAN-60.

`createAdminCorrelation` preserva o identificador criado no servidor nos logs,
nas respostas e no `request_id` da auditoria. Não aceitar identificadores de
sessão ou correlação enviados pelo cliente. As APIs existentes, páginas e
Server Action de configurações usam esse contrato. Falhas de auditoria propagam
para o tratamento seguro da entrada com o mesmo identificador.

Níveis:

- `INFO`: início e conclusão bem-sucedida;
- `WARN`: falha controlada de validação, regra de configuração ou recusa de
  autenticação/autorização; nas respostas explícitas, status abaixo de 500;
- `ERROR`: falha inesperada, indisponibilidade da autorização ou resposta 5xx;
- `CRITICAL`: disponível para falha crítica explicitamente classificada pelo
  consumidor; não transforma qualquer erro 5xx em incidente crítico.

O campo `level` define a gravidade; todos os níveis saem em stdout. Não é
necessário usar stderr para classificar um erro. Os nomes de operação vêm de
uma lista controlada; novos consumidores devem ampliá-la junto com seus testes.
Um nome desconhecido é registrado como `unknown`, sem expor o texto recebido.

Snapshots e resumos de auditoria, payloads HTTP e respostas do provedor não
devem ser enviados ao logger. A projeção descarta todo campo desconhecido,
inclusive senha permanente/temporária, token, cookie, sessão, API key, secret,
hash, HMAC, salt e material criptográfico. Texto livre, mensagens, nomes e
códigos brutos de erros também são descartados. Essa abordagem evita depender
da grafia do campo sensível. Não usar `console` diretamente nos consumidores.

O contexto permite apenas `cpf` e `email` com máscaras completas
(`***.***.***-**` e `[EMAIL_MASCARADO]`), `status`, `count` e `durationMs` como
inteiros não negativos, e os contêineres `context`, `details`, `items`, `error`
e `cause`, sanitizados recursivamente. Erros registram somente tipo controlado
(`Error`, `TypeError` ou `SyntaxError`) e causa sanitizada. Campos extras nunca
sobrescrevem a correlação ou o nível. Objetos cíclicos são interrompidos; listas
têm até 25 elementos e a profundidade máxima é 5. Getters customizados e
`toJSON` não são executados; objetos impossíveis de inspecionar são descartados.

Somente em `notificacoes.processar`, o contexto também admite a etapa controlada
`configuracao`, `runtime` ou `processamento`. Erros podem registrar um código
exato da lista fechada em `logging.ts`, para distinguir arquivo/módulo ausente,
conexão/certificado e falhas Prisma conhecidas. Códigos desconhecidos, mensagens,
metadados e caminhos continuam descartados; os demais consumidores não recebem
essa exceção. O service de entrega preserva somente o código permitido ao
substituir uma falha por erro controlado, sem reter a causa original. O detalhe
fica no log interno, com a mesma correlação, nunca na resposta HTTP.

Stack traces ficam desligados por padrão. Somente no servidor em ambiente
`NODE_ENV=development`, com `ADMIN_LOG_STACK_TRACES=true` definido pelo operador
técnico autorizado, a projeção inclui até 20 posições numéricas (`line` e
`column`), limitando a leitura a 8192 caracteres. Mensagens, nomes de funções,
caminhos e URLs nunca saem no trace. Em produção o trace continua desabilitado,
mesmo com a flag. O acesso aos logs do container deve ficar restrito à equipe
técnica autorizada; a flag não é entrada HTTP nem configuração editável na UI.

As respostas públicas preservam suas mensagens controladas e genéricas com
`correlationId`; nenhum contexto técnico ou stack é enviado ao navegador.
Para suporte, localizar o identificador exibido ao usuário e conferir a
operação, resultado, status e gravidade nas linhas de log.
Decisão de auditoria: [ADR-024](adrs/ADR-024-auditoria-administrativa.md).

## Retenção administrativa — contrato aprovado em 29/09/2026

Decisão das issues DAN-51 e DAN-44. A configuração da DAN-51 está na `main`;
o cálculo da DAN-44 está implementado localmente, sem publicação comprovada:

- prazo padrão indefinido;
- opções de 1, 2, 5 e 10 anos, indefinido ou período personalizado de 1 a
  120 meses inteiros;
- contagem a partir da data do evento auditado;
- expiração somente como classificação lógica: os registros permanecem
  armazenados, consultáveis e exportáveis com as mesmas permissões;
- mudanças afetam novos registros por padrão; aplicação retroativa exige
  confirmação explícita e recalcula a classificação dos registros anteriores;
- nenhuma exclusão ou edição do conteúdo original, antes ou depois da expiração.

A DAN-51 define, valida, persiste e audita a política e seu alcance. A DAN-44
consome essa política, calcula a expiração e executa sua aplicação temporal e
retroativa. O aceite da DAN-51 não depende do motor da DAN-44. O contrato de
consulta e exportação deve ser respeitado pela interface da DAN-43.

A DAN-51 reutiliza a auditoria DAN-42 e salva duas configurações com suas
auditorias na mesma transação. Cada decisão gera dois eventos `CONFIGURACAO`,
com valores anterior/novo, executor, versões e `request_id` compartilhado.
Eventos anteriores são preservados. Consulte o
[contrato de configuração e consumo](modulos/admin/CONFIGURACOES.md#auditoria--dan-51).
Implementação local não comprova integração ou publicação em produção.

### Cálculo na leitura — DAN-44

`AuditoriaRetencaoService` em `src/modules/admin/auditoria/retencao.service.ts`
reconstrói as decisões pelos pares de configuração, versão, executor e
`request_id`. Valida a sequência desde a versão 1, ações de criação/atualização,
valores anteriores/novos e correspondência com as configurações atuais. Pares
ausentes, duplicados ou incompatíveis geram `AUDITORIA_RETENCAO_HISTORICO_INVALIDO`,
sem expor snapshots nem assumir indefinido para ocultar corrupção.
Executores devem coincidir no par; ambos nulos são aceitos para preservar o
histórico caso uma exclusão autorizada aplique o `onDelete: SetNull` do schema.

Antes da primeira decisão, a retenção é indefinida. Cada decisão prospectiva
vale para eventos com data igual ou posterior à maior data dos dois eventos
do par. Uma decisão retroativa vale também para eventos anteriores; decisões
posteriores são processadas pela versão, preservando retroatividades históricas
mesmo após novas alterações prospectivas. A confirmação continua sendo exigida
na escrita pela DAN-51, sem nova auditoria ou escrita durante a leitura.

O resultado acrescenta `retencao: { meses, expiraEm, situacao }` somente a
eventos `ADMIN`. Zero meses produz `expiraEm: null` e `INDEFINIDA`; os demais
prazos somam meses de calendário UTC à data original, preservando horário e
ajustando dias inexistentes ao último dia do mês. No instante do vencimento,
a situação passa de `VIGENTE` para `EXPIRADA`. O relógio da consulta serve para
comparar o vencimento; não representa uma reconstrução da política conhecida
em uma data passada. Nenhum evento é excluído, atualizado ou filtrado por isso.

O detalhe administrativo do usuário carrega os 20 eventos já previstos e o
histórico completo da política na mesma transação `RepeatableRead`, pelo
repository. O service reconstrói a política uma vez e usa um único instante de
consulta para todo o lote. A resposta serializa vencimentos em ISO UTC e mantém
`admin.usuarios.visualizar`, a projeção anterior e o cache `private, no-store`.
Eventos dos demais módulos permanecem inalterados.

Para a consulta/exportação da DAN-43, o repository deve chamar
`readRetencaoHistory(tx)` uma vez na mesma transação `RepeatableRead` da consulta
dos eventos autorizados. O service cria uma instância de `AuditoriaRetencaoService`
e chama `classify(evento, instante)` em cada resultado, sem filtrar expirados.
Não paginar o histórico de decisões. Esses contratos internos não concedem
permissão de acesso e não substituem a autorização da entrada. A interface e
o endpoint de exportação pertencem à DAN-43, descrita abaixo.

Sem migration, configuração adicional, job ou atualização em massa. O custo
da leitura inclui todo o histórico de decisões, não toda a tabela de auditoria.

## Consulta administrativa — DAN-43

A página `/administracao/auditoria` consulta exclusivamente eventos `ADMIN`,
inclusive quando o executor é o Admin ativo. A página, os endpoints GET
`/api/administracao/auditoria`, `/[id]` e `/exportar` e o service exigem
`admin.auditoria.gerenciar`. Essa permissão também autoriza o detalhe técnico;
não concede consulta a RH, Licitações ou Core. Não existem ações de alteração
ou exclusão de eventos nesta interface.

Filtros combináveis: `inicio`/`fim` como datas ISO, `usuarioId` (UUID ou
`SEM_EXECUTOR`), `acao`, `entidade`, `criticidade` (`NORMAL`/`ALTA`) e `pagina`.
O módulo é fixo `ADMIN`; outro módulo ou parâmetro desconhecido é rejeitado.
As datas representam dias completos de America/Sao_Paulo, incluindo mudanças
históricas de horário de verão, com início inclusivo e fim exclusivo no UTC.
A listagem possui 20 itens por página, ordenados por data e ID decrescentes.
As opções de filtros também se limitam a eventos administrativos.

A listagem não devolve snapshots. O detalhe e o CSV projetam somente os campos
permitidos pelo contrato de escrita, validando seus tipos campo a campo para
aceitar snapshots legados parciais. Campos desconhecidos ou inválidos são
omitidos; entidades desconhecidas não expõem snapshots; `SECRET` permanece
`[PROTEGIDO]`. Resumos existentes são apresentados pelo vocabulário controlado,
sem texto bruto do banco; a ausência de resumo é preservada. A visão técnica
inclui IDs, correlação, versão e os mesmos dados já sanitizados.

Cada leitura usa uma transação `RepeatableRead` para eventos e histórico integral
da política, com um único instante de classificação por lote. Registros expirados
continuam consultáveis e exportáveis. Histórico de retenção inválido interrompe
a leitura com erro controlado e correlação, sem assumir retenção indefinida.

Decisão aprovada em 12/11/2026: somente CSV nesta entrega, sem XLSX ou dependência
nova. Exporta todos os resultados filtrados, independentemente da página, até
10 mil eventos. Acima disso retorna 422 e pede filtros mais restritos; nunca
trunca silenciosamente. O arquivo usa UTF-8 com BOM, separador `;`, aspas
escapadas e neutralização de células interpretáveis como fórmulas. Inclui
metadados, comparação sanitizada e classificação de retenção. Exportação vazia
contém somente cabeçalho. Respostas JSON/CSV usam `Cache-Control: private, no-store`.

Validação manual local: entrar em Administração → Auditoria, combinar filtros,
abrir um evento e comparar antes/depois; exportar CSV e conferir os mesmos
filtros, incluindo eventos expirados. A implementação não modifica registros
existentes, não requer migration e não comprova publicação em produção.

## Operações auditadas

- criação;
- edição;
- inativação;
- reativação;
- alteração de código;
- atribuição e remoção de perfis;
- alteração de permissões do perfil;
- inativação e reativação de usuário;
- alteração dos destinatários;
- importação;
- configuração de vigência.

## Regra transacional

A alteração de negócio e a auditoria ocorrem na mesma transação.

O envio de e-mail não possui regra transacional final definida.

## Correlação administrativa

Nas escritas administrativas, `request_id` guarda o `correlationId` gerado na
entrada da operação. A criação manual de usuário, a emissão de senha temporária
associada e a alteração de configuração usam o mesmo valor em seus registros.
Falhas de compensação da criação também preservam esse identificador. Consultas
e falhas anteriores à escrita não geram auditoria apenas por terem um código;
seus eventos técnicos e respostas de erro carregam o mesmo identificador.

## Criticidade

Eventos usam `NORMAL` por padrão. Alterações das políticas administrativas de
segurança usam `ALTA` e são gravadas na mesma transação da configuração. A
classificação não autoriza exposição de senha, token ou conteúdo de sessão.

## Licitações e valores financeiros

`auditoria.visualizar_licitacoes` autoriza consultar a auditoria do módulo, mas
não concede acesso financeiro.

Valores financeiros em eventos de auditoria somente podem ser retornados quando
o usuário também possuir `licitacoes.contratos.visualizar_valores`. A redaction
deve ocorrer no backend antes da resposta ao cliente.

## Cadastro público

São auditadas:

- criação da pendência;
- mudança de status da pendência.

Esses registros são gravados na mesma transação da pendência, com:

```text
usuario_id = null
request_id obrigatório no service
```

Na confirmação do cadastro corporativo, o evento `USUARIO` de `CRIACAO`
registra `uf_lotacao` nos dados novos e nos campos alterados quando a UF foi
informada. A auditoria administrativa usa as mesmas UFs aceitas no cadastro.

Não geram auditoria geral:

- consulta de CPF;
- decisão e persistência do rate limit;
- reenvio de confirmação;
- vínculo isolado do `auth_user_id`.

Os dados da auditoria do cadastro público nunca incluem:

- CPF ou IP;
- HMAC de CPF ou IP;
- senha;
- token;
- nonce;
- e-mail completo.

Após autenticação validada, inconsistências de vínculo geram uma auditoria técnica:

```text
modulo = CORE
entidade = CADASTRO_PUBLICO_AUTH
acao = INCONSISTENCIA_VINCULO_AUTH
usuario_id = null
request_id obrigatório
```

Os dados contêm somente um código técnico controlado. Não são gravados token,
sessão, CPF, e-mail, ID do Supabase, metadata completa, stack trace ou mensagem
bruta do SDK.
