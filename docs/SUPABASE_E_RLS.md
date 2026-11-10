# Supabase e RLS

## Desenvolvimento

Desenvolvimento e validação manual usam Supabase Docker local, schema `dev`.
Integrações automatizadas usam `test`, com dados próprios. O `public` compartilhado
não é ambiente de teste: aplicações exigem aprovação dos testes locais e, depois,
autorização específica para produção.

Preparação em [Docker local](DOCKER_LOCAL.md); preservação de dados e autorizações
em [Ambientes](AMBIENTES.md).

## RLS

- habilitar nas tabelas operacionais;
- negar por padrão;
- nenhuma leitura direta está aprovada inicialmente;
- escritas passam pelo servidor;
- policy nova exige testes.

## Permissões

RLS não deve depender apenas do menu.

A autorização deve ser validada pelo backend antes do repository.

## Cadastro público

A migration `0003_cadastro_publico` habilita RLS em:

```text
cadastros_pendentes
tentativas_cadastro_publico
```

Não existem policies públicas, para `anon` ou para `authenticated`. O fluxo escreve
somente pelo backend.

A migration foi aplicada com sucesso nos schemas `test` e `public`. As duas
tabelas foram iniciadas sem registros e a migration não criou conta Auth, usuário
local nem Admin.
