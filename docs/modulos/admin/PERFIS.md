# Gerenciamento de perfis

O GTI disponibiliza o cadastro em `/gti/perfis-permissoes`, com
busca por nome, filtro de status e páginas de 20 registros. Perfis novos começam
ativos, sem permissões associadas. A ADM-011 permite gerenciar suas permissões
na ação **Permissões** da mesma listagem.

O endereço anterior de perfis redireciona para o cadastro protegido.
Em **GTI → Usuários**, quem pode consultar usuários abre a lista e quem possui
apenas permissão de atribuição seleciona por ID. Nas listas do GTI e da
Administração, **Gerenciar perfis** abre um diálogo sobre a lista. Ao salvar ou
cancelar, os filtros e a página são preservados. A seleção por ID abre o endereço
direto `/gti/usuarios/[id]/perfis`, que oferece retorno à entrada disponível.
A atribuição exige `admin.usuarios.gerenciar_perfis`.
O cadastro manual mantém seu fluxo de perfil inicial. Os endereços anteriores
da API delegam aos mesmos serviços.

Em **Conferir alteração**, a prévia mostra os perfis adicionados e removidos,
o status da conta após salvar e as permissões efetivamente ganhas ou perdidas.
Escolha a área na lateral ou, no celular, no seletor acima da lista. **Mostrar
códigos** exibe os identificadores técnicos junto às descrições. **Voltar à
seleção** preserva as escolhas sem salvar.

## Autorizações

| Operação | Permissão exigida no servidor |
| --- | --- |
| Listagem | `admin.perfis.visualizar` |
| Criação e edição de nome/descrição | `admin.perfis.gerenciar` |
| Prévia de impacto, inativação e reativação | `admin.perfis.alterar_status` |
| Catálogo, prévia e alteração das permissões do perfil | `admin.perfis.gerenciar_permissoes` |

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

## Permissões do perfil

A seleção segue módulo → funcionalidade → ação e usa somente códigos oficiais
de `prisma/seed-core.ts` já persistidos. Não existe edição de definições do catálogo.
O GTI reúne **Portais**, **Perfis e Permissões** e **Usuários**. A recuperação
da conta Admin aparece em **Administração**. As auditorias de Licitações e RH/DP
aparecem em seus módulos, com os códigos legados preservados.

O switch ao lado do módulo marca todas as permissões do grupo quando a seleção
está vazia ou parcial. Desligá-lo limpa a seleção daquele módulo. A contagem mostra
quantas permissões estão selecionadas e as alterações passam por **Conferir impacto**
antes da confirmação.

`GET /api/gti/perfis/[id]/permissoes` consulta a seleção;
`POST /api/gti/perfis/[id]/permissoes/impacto` calcula a prévia;
`PATCH /api/gti/perfis/[id]/permissoes` grava após confirmação.
Todos exigem `admin.perfis.gerenciar_permissoes` no service e retornam respostas
privadas, sem cache. Entrada desconhecida, código inválido e duplicidade na
seleção são rejeitados. O executor e a correlação são obtidos no servidor.

Antes de qualquer gravação, inclusive inclusão sem usuários e remoção sem
usuários, a interface apresenta inclusões, remoções e todos os usuários vinculados.
Para usuários regulares ativos, distingue novas permissões efetivas, perdas e
permissões removidas deste perfil que continuam concedidas por outro perfil ativo.
Perfil inativo não concede acesso; Admin mantém sua exceção. Usuários inativos
ou aguardando acesso não são liberados por essa alteração. Nenhum status de
usuário é alterado; um perfil ativo sem permissões continua sendo um perfil ativo.

A gravação exige confirmação explícita, versão e resumo SHA-256 da prévia.
Sob o mesmo lock transacional do cadastro, o servidor recalcula o impacto e
rejeita prévias obsoletas, inclusive por alterações de usuários ou de sobreposição
com outros perfis. Em conflito, recarregue as permissões e confira uma nova
prévia. Cancelar ou voltar à seleção não grava.

Somente associações adicionadas/removidas são escritas. A versão do perfil é
incrementada e o evento `ALTERACAO_PERMISSOES` é gravado na mesma transação:
`dadosAnteriores.permissaoIds` contém apenas IDs removidos e
`dadosNovos.permissaoIds` apenas IDs adicionados, com executor e correlação.
Permissões mantidas não são copiadas para a auditoria. Sem diferenças, não há
escrita, incremento de versão ou evento. Falha na auditoria desfaz associações
e versão. Não há migration nem alteração no Supabase Auth.
