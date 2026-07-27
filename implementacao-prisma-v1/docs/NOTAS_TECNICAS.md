# Notas técnicas

## E-mail em `usuarios`

Foi incluído como campo técnico sincronizado com o Supabase Auth.

Ele permite:

- localizar o usuário antes da autenticação;
- contar tentativas da senha temporária;
- listar contas no módulo Administrador.

Não substitui o Supabase Auth como fonte da credencial.

## Revogação de sessões

A alteração de senha é uma ação sensível no Supabase Auth, mas access tokens já
emitidos podem permanecer válidos até expirarem.

Por isso, o backend sempre consulta o status local e bloqueia usuário inativo ou
em fluxo obrigatório de troca, independentemente da validade do JWT.

A implementação exata da revogação administrativa será feita no módulo Auth.

## RLS

As tabelas estão com RLS habilitada.

Nenhuma policy ampla foi criada porque nenhuma leitura direta do navegador foi
aprovada.

## Extensão `btree_gist`

A migration 0002 usa `btree_gist` para impedir faixas ativas sobrepostas.

A aplicação deve validar o mesmo caso antes de chegar ao banco para devolver
mensagem amigável.
