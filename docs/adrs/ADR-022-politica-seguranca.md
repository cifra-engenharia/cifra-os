# Política administrativa de segurança

## Status

Aceito.

## Contexto

O sistema precisa alterar políticas de senha, senha temporária e sessão sem
espalhar constantes pelos módulos. Timeout e duração máxima não podem depender
somente do navegador nem de recursos opcionais do provedor de autenticação.

## Decisão

As definições oficiais permanecem no catálogo tipado de configurações. O
backend da aplicação é a camada confiável para validar novas senhas e expiração
de sessão.

Cada sessão é identificada pelo `session_id` validado pelo Supabase e captura,
no fluxo de login, o timeout por inatividade e a duração máxima vigentes.
Requisições posteriores atualizam a atividade no servidor e preservam o snapshot
até o encerramento da sessão. A ausência do snapshot fora do login falha fechada,
evitando que a renovação do access token reinicie a duração máxima.

Alterações das seis políticas de segurança exigem
`admin.configuracoes.seguranca`, confirmação explícita e auditoria transacional
de criticidade `ALTA`.

## Consequências

- mudanças de sessão são previsíveis e alcançam somente novas sessões;
- o backend continua protegendo o acesso mesmo sem controles opcionais do plano
  do provedor;
- uma nova tabela local registra somente identificador e tempos da sessão, sem
  tokens ou credenciais;
- revogação emergencial permanece uma operação distinta;
- consumidores futuros, como senha temporária, devem usar o service tipado em
  vez de duplicar defaults.
