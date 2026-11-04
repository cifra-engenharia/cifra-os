# Reconciliação de Auth e banco — DAN-47

## Acesso e cobertura

O Admin ativo usa **Administração → Pendências → Conferência de contas**.
O backend autoriza novamente no service e revalida o Admin no banco em cada
etapa. Permissão de resolver pendências não concede acesso à reconciliação.

A consulta lista operações abertas de alteração de e-mail e substituição do
Admin, inclusive interrompidas sem pendência. Cada página consulta até vinte
operações de cada origem. **Conferir** consulta o Auth da operação escolhida;
inconsistência ou interrupção cria uma ocorrência crítica idempotente e mantém
o bloqueio. Não há varredura geral do Auth, agendador ou cobertura da criação
manual de usuário.

Conferência e execução usam POST em `/api/administracao/reconciliacao`, com
origem igual à URL configurada da aplicação. GET somente lista. As respostas
são privadas e sem cache; nenhuma senha, HMAC ou payload bruto é exposto.

## Alteração de e-mail

A tela mostra endereço anterior, pretendido e encontrado no Auth. O Admin
seleciona **Restaurar e-mail anterior** ou **Concluir troca para o novo e-mail**
e confirma. Identidade, tipo regular, versão e unicidade são revalidados.
Endereço inesperado, identidade ausente ou consulta inconclusiva conservam o
bloqueio. Concluir a troca remove as sessões locais; restaurar preserva-as.
Status e perfis não são alterados pela reconciliação.

Por decisão autorizada em 04/11/2026, o produtor original também persiste o UUID
da escrita, endereço alvo e incerteza **antes** de chamar o Auth. A atualização
grava `app_metadata.admin_email_attempt` junto do e-mail. Rejeição explícita do
provedor pode consumir outra tentativa dentro do limite original de três;
timeout ou resposta perdida não autorizam repetição nem compensação. A prova
exige identidade, endereço alvo e marcador coincidentes. Sem ela, a conta fica
inconsistente até investigação. Uma leitura indisponível não autoriza escrita.

Operações abertas anteriores à migration 0029 que já tinham tentativas de
escrita são marcadas `authLegadoIncerto`. Não possuem prova retroativa e não
podem ser corrigidas automaticamente. Conferir o incidente e definir um
procedimento específico é necessário; resolver a pendência manualmente ou
alterar flags diretamente não constitui prova do resultado externo.

## Substituição do Admin

A reconciliação confere UUID, e-mail e `admin_transfer_id`. Retoma preparação
ou limpeza de candidatura cancelada/expirada; não emite senha nem promove o
sucessor. Após preparar a identidade, o Admin volta a **Substituir Admin** para
retomar a emissão; senha e confirmação de posse continuam no fluxo original.
Se houver escrita de senha incerta, exige também seu marcador já existente.

Identidade sem vínculo comprovado nunca é adotada ou excluída. Ausência após
criação incerta não prova falha e mantém investigação. Uma criação comprovada
pode passar para exclusão se a candidatura expirar durante a recuperação.
Falha de exclusão com a identidade própria ainda presente admite nova tentativa
confirmada; cada tentativa registra sua etapa sem zerar contadores anteriores.

`bloqueioReconciliacao` impede consumo da temporária, sessão restrita, reemissão,
confirmação e outras ações originais enquanto o incidente não for reconciliado.
Resolver o atendimento não remove esse bloqueio. O Admin atual permanece ativo.
A troca final do Admin também aguarda tentativas de reconciliação de e-mail
pendentes, para não retirar a autoridade de quem deve retomá-las.

## Tentativas, concorrência e incidentes

Cada confirmação gera UUID próprio, origem, ação, executor, versão e correlação.
A mesma chave com o mesmo conteúdo retorna ou retoma a tentativa; conteúdo
diferente gera conflito. Resultados: `CONCLUIDA`, `FALHA`, `INVESTIGAR` e `INCERTA`.
Resultado incerto mantém a chave pendente; uma confirmação diferente não pode
encobrir escrita em andamento. A interface preserva o pedido após falha de rede
e permite retomar pelo histórico, inclusive após recarregar.

E-mail compartilha o mutex da operação original. Substituição compartilha seu
mutex e reserva de dez minutos. As chamadas ao Auth têm timeout de cinco
segundos. Etapas externas são precedidas de persistência; retomada confere o
efeito antes de escrever. Etapas e resultados geram auditoria com campos
permitidos e logs sanitizados correlacionados. Resultados repetidos não duplicam
auditoria/histórico.

Correção local, desbloqueio, resultado, histórico e resolução da pendência
compartilham transação. Falha de auditoria desfaz essas alterações, preservando
a intenção persistida para retomada. O histórico mantém tentativas anteriores;
contadores do produtor nunca são zerados pela reconciliação.

Migrations aditivas: `0027_reconciliacao_auth_banco`,
`0028_bloqueio_reconciliacao_substituicao` e `0029_prova_escrita_email`.
Tentativas têm FKs restritivas, unicidade de operação pendente e RLS sem policies.
Nesta entrega, aplicação e validação são exclusivamente em Docker `dev`/`test`.
Produção depende das aprovações separadas descritas em `docs/AMBIENTES.md`.

## Validação manual

1. Com Admin local, consultar operações e conferir uma fixture de e-mail
   divergente. Verificar endereços e pendência crítica; executar uma escolha
   confirmada e conferir o resultado, bloqueio, sessões e histórico.
2. Repetir uma tentativa com resposta perdida: não deve haver nova escrita.
   Uma fixture legada sem prova deve permanecer bloqueada para investigação.
3. Conferir uma candidatura interrompida, retomar preparação ou limpeza e
   verificar que o Admin ativo e o fluxo de confirmação de posse são preservados.
   Usuário regular deve receber acesso negado à API.
