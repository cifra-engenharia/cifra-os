# Supabase e RLS

## Desenvolvimento

- projeto remoto compartilhado;
- qualquer desenvolvedor pode aplicar migrations;
- qualquer desenvolvedor pode criar e apagar dados.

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
