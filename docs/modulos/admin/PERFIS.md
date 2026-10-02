# Gerenciamento de perfis

A ADM-010 disponibiliza o cadastro em `/administracao/perfis-permissoes`, com
busca por nome, filtro de status e páginas de 20 registros. Perfis novos começam
ativos, sem permissões associadas. A associação de permissões pertence à ADM-011.

## Autorizações

| Operação | Permissão exigida no servidor |
| --- | --- |
| Listagem | `admin.perfis.visualizar` |
| Criação e edição de nome/descrição | `admin.perfis.gerenciar` |
| Prévia de impacto, inativação e reativação | `admin.perfis.alterar_status` |

As permissões são independentes. O cadastro rejeita campos extras, incluindo
status, executor e tipo de usuário. O executor vem da autorização no servidor.
As respostas são privadas e não armazenáveis em cache. A prévia apresenta somente
identificação por e-mail, status anterior/posterior, tipo e existência de outro
perfil ativo; não concede acesso ao detalhe administrativo do usuário.

## Nomes e concorrência

Novas gravações removem espaços nas extremidades e reduzem espaços consecutivos.
A comparação ignora caixa e preserva acentos. `Operador RH` e ` operador   rh `
são equivalentes; `Secretaria` e `Secretária` são diferentes. A comparação também
abrange nomes legados e perfis inativos, sem renomear registros existentes.
Duplicidade informa o perfil existente; reativação exige ação explícita e a
permissão correspondente. Colisões legadas não são mescladas ou excluídas.

Um lock consultivo transacional comum serializa as escritas de perfis e a
atribuição de perfil na criação manual de usuário. As leituras após o lock usam
`READ COMMITTED`. A constraint única original permanece; não há migration ou
garantia de normalização para escritas externas à aplicação. A serialização
global é adequada ao fluxo administrativo atual, mas limita sua concorrência.

Edição exige a versão atual. A confirmação de status envia versão e resumo
SHA-256 da prévia, recalculado dentro da transação antes de gravar. Mudanças na
composição, identificação, versões dos usuários ou resultado do impacto exigem
nova conferência. Esse resumo detecta obsolescência; não substitui autorização.
Cancelar a prévia não grava nada.

## Status e auditoria

A regra é a [ADR-017](../../adrs/ADR-017-status-por-perfis.md).
A inativação do último perfil ativo leva o usuário regular a `AGUARDANDO_ACESSO`;
a reativação devolve o usuário aguardando a `ATIVO`. Outro perfil ativo mantém
acesso. `INATIVO` e a exceção do Admin são preservados.

Perfil, status dos usuários e auditorias são gravados na mesma transação, com
incremento de versões e a mesma correlação. Falha na auditoria desfaz tudo.
Os vínculos, permissões e histórico permanecem; não existe endpoint de exclusão.
Não há alteração no Supabase Auth. A próxima requisição protegida consulta o
status e as permissões atualizados no banco local.

Os testes de integração de perfis e criação manual usam exclusivamente o schema
`test`, com registros próprios, cobrindo concorrência, rollback, versões,
confirmação e autorização após a alteração.
