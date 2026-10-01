# Status por perfis ativos

## Status

Aceito.

## Decisão

Usuário regular alterna automaticamente entre AGUARDANDO_ACESSO e ATIVO conforme possua perfis ativos, sem reativar automaticamente um usuário INATIVO.

## Detalhamento aprovado em 28/09/2026

| Operação | Resultado para usuário regular |
| --- | --- |
| Atribuir o primeiro perfil ativo | Passa de `AGUARDANDO_ACESSO` para `ATIVO` automaticamente. |
| Remover o último perfil ativo | Após confirmação, passa para `AGUARDANDO_ACESSO`. |
| Inativar perfil utilizado | Exibir os usuários afetados e confirmar o impacto; quem ficar sem perfil ativo passa para `AGUARDANDO_ACESSO`. |
| Reativar perfil ainda associado | Após confirmação do impacto, usuários em `AGUARDANDO_ACESSO` com esse perfil voltam a `ATIVO`. |
| Alterar perfis de usuário `INATIVO` | A regra automática nunca reativa o usuário; permanece `INATIVO`. |

`AGUARDANDO_ACESSO` representa ausência de perfil ativo. Não existe opção de
manter esse estado ao atribuir o primeiro perfil ativo. `INATIVO` representa
bloqueio administrativo explícito e exige reativação administrativa separada.
A proibição de atribuir perfil a usuário inativo permanece vigente.

A conta Admin segue sua regra própria de acesso, independente de perfis.
As permissões atualizadas são verificadas no backend na próxima requisição
protegida. A aprovação desta regra não significa que os fluxos de gerenciamento
de perfis já estejam implementados.
