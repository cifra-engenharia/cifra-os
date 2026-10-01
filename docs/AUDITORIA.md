# Auditoria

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
