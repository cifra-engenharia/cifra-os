# Auditoria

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

A migration aditiva `0011_auditoria_administrativa` adiciona resumo opcional e
índice de `request_id`. Não modifica eventos antigos, não preenche resumos
inventados e não muda RLS ou permissões. Foi aplicada em `test` e, com
autorização explícita em 01/10/2026, em `public`. A aplicação em `public`
incluiu a predecessora pendente `0010_senha_temporaria`, após backup lógico
das tabelas afetadas e do histórico de migrations. Os 33 eventos de auditoria
existentes permaneceram intactos. Novas aplicações seguem o
[checklist operacional](modelos/CHECKLIST_APLICACAO_MIGRATIONS.md).

## Política de dados em logs

Snapshots e resumos de auditoria não devem ser enviados a logs técnicos.
Os logs administrativos existentes mantêm operação controlada, resultado,
status e `correlationId`; nunca recebem before/after, senha, token, secret,
material criptográfico, sessão, erro bruto ou resposta do provedor. Falhas de
auditoria propagam para o tratamento seguro da entrada, preservando o mesmo
identificador. A política completa de logging continua na ADM-033 / DAN-59.
Decisão técnica: [ADR-024](adrs/ADR-024-auditoria-administrativa.md).

## Retenção administrativa — contrato aprovado em 29/09/2026

Decisão das issues DAN-51 e DAN-44, ainda sem implementação:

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

A aprovação resolve as decisões de negócio; a implementação ainda depende
da auditoria DAN-42 e, para a DAN-44, da configuração DAN-51.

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
