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
