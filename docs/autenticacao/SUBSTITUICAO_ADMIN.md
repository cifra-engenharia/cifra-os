# Substituição do Admin — DAN-41 / ADM-015

## Contrato

Somente o Admin ativo, com sessão operacional normal, prepara, consulta, retoma,
reemite ou cancela uma candidatura em **Administração → Substituir Admin**.
Recuperação do acesso do Admin continua na DAN-38. A conta regular do sucessor,
se existir, não é convertida nem alterada.

O e-mail deve ser exclusivo e pertencer a `cifraengenharia.com.br`. A candidatura
não é um usuário inativo: `substituicoes_admin` guarda sua operação e credencial
vigente; `sessoes_candidatura_admin` guarda seu acesso restrito. Somente a
transação final cria um `Usuario` `ADMIN/ATIVO`, sem funcionário ou perfis.

Há uma operação aberta por vez, com prazo fixo de 24 horas desde a criação.
Reemissão preserva o prazo original. A temporária usa geração criptográfica,
HMAC e política administrativa existentes: padrões de 30 minutos, uso único e
três falhas, mais limites de 10 tentativas/IP e 5/identidade em 15 minutos.
Os identificadores de limite são HMACs, compartilhando a infraestrutura de
tentativas de senha temporária. Não há envio de e-mail.

O texto da temporária é retornado somente na emissão. Consulta e repetição da
preparação nunca o recuperam. Resposta perdida exige reemissão. Reemitir anula
a credencial anterior e remove todas as sessões restritas da geração anterior.
O HMAC é anulado ao consumir, bloquear por falhas, invalidar ou constatar expiração.

A DAN-61 preserva chave e endereços submetidos quando a preparação falha,
inclusive se a consulta posterior estiver indisponível. O formulário reapresenta
os campos para repetição com a mesma chave, sem recuperar senha anterior.
Garantias e cobertura: [operações críticas](../modulos/admin/OPERACOES_CRITICAS.md).

## Entrada e conclusão

O login reconhece a candidatura após rejeição da senha comum. Consome a
temporária, reutiliza a criação de sessão por magic link sem envio e confere
identidade/claims. O snapshot restrito vincula `session_id`, identidade Auth,
operação e geração. Não se cria esse snapshot em acesso comum ou por renovação
do token. Uma falha após consumo exige nova emissão.

`CANDIDATURA_ADMIN` encaminha exclusivamente a `/assumir-administracao`.
A autorização operacional aceita somente `AUTORIZADO`; os helpers de Admin e
permissões rejeitam a candidatura. Admin histórico inativo continua bloqueado.
Inatividade e duração absoluta são capturadas na criação da sessão (padrões de
quatro e oito horas), sempre limitadas pelo prazo da candidatura.

O sucessor informa senha, repetição e confirmação explícita da posse. O servidor
valida a política e atualiza a senha no Auth antes da troca local. Cada nova
confirmação configura a senha efetivamente informada, inclusive depois de falha
no banco; nenhuma senha definitiva é persistida para retomada.

A transação final revalida operação, prazo, sessão/geração, identidade preparada,
senha confirmada no Auth e Admin de origem. Inativa o anterior, cria o sucessor,
remove sessões locais do anterior e da candidatura e grava auditoria `ALTA`.
Falha em qualquer escrita, inclusive auditoria, desfaz a transação inteira.
O sucessor precisa fazer novo login com a senha definitiva. Uma repetição da
confirmação concluída, pela mesma identidade e sessão, apenas retorna o resultado.

O índice existente rejeita dois Admins ativos. O trigger diferido rejeita a
remoção/inativação isolada do último; permite zero temporariamente dentro da
transação da troca. Conta a tabela que disparou o evento, independente do
`search_path`. Atualizações que mantêm o Admin ativo não adquirem o mutex da
transferência. Esse mecanismo não cria o primeiro Admin nem reabre o bootstrap.

## Falhas, cancelamento e manutenção

Estados abertos: `PREPARADA`, `PRONTA`, `CONFIRMANDO`, `CANCELANDO`, `EXPIRANDO`.
Estados terminais preservados: `CONCLUIDA`, `CANCELADA`, `EXPIRADA`.
Versão e reserva de execução de dez minutos serializam as ações. Cada etapa
persiste separadamente, sem manter transação de banco aberta durante chamadas
ao Auth. Escritas por etapa possuem até três tentativas persistidas, com espera
progressiva de 250/500 ms; chamadas externas usam timeout de cinco segundos,
inclusive a criação da sessão restrita. Reemissão inicia outra geração da senha,
mas não reinicia as tentativas de criação ou exclusão da identidade.

A identidade Auth recebe UUID reservado antes da chamada, senha interna aleatória
e `app_metadata.admin_transfer_id`. Retomada confere UUID, e-mail e marcador.
Nunca adota ou exclui identidade apenas pela coincidência de e-mail.

Uma criação com resultado incerto permanece marcada em `criacaoIncerta`.
Ausência momentânea no Auth não permite repetir a criação nem encerrar a limpeza:
é preciso localizar o vínculo confirmado. Rejeição definitiva permite tentativa
seguinte dentro do limite. Essa escolha impede que uma criação atrasada apareça
depois de um cancelamento considerado concluído.

Cada escrita de senha persiste `senhaTentativaId`/`senhaIncerta` antes da chamada
e grava o mesmo identificador em `app_metadata.admin_transfer_password_attempt`
junto com a senha. Resposta perdida é reconciliada por esse marcador. Sem prova,
não há outra escrita de senha, reemissão ou promoção. Após prova, uma nova
confirmação pode configurar outra senha dentro do limite da geração. Exclusão
confirmada da identidade permite cancelar mesmo com atualização de senha incerta,
pois atualização por ID não recria uma identidade excluída.

Cancelamento e expiração retiram imediatamente o acesso da candidatura. A
expiração é conferida em todo acesso; a ação autenticada **Atualizar e retomar**
executa a exclusão da identidade própria. Não há novo agendador. Falha de
exclusão ou resultado incerto mantém a operação aberta e registra pendência
`CRITICA`, com evento idempotente igual ao UUID da operação. Resolver a pendência
na central não promove nem desbloqueia a candidatura. Ao esgotar tentativas sem
prova, o Admin permanece ativo; a operação conserva os dados para conferência.
A reconciliação pela central é descrita no
[fluxo da DAN-47](../modulos/admin/RECONCILIACAO_AUTH_BANCO.md).
Detecção pela central persiste bloqueio específico, liberado somente após prova
de consistência. O reconciliador não emite credencial nem promove o sucessor.
Tentativas pendentes de reconciliação de e-mail impedem a troca final do Admin
para preservar a possibilidade de retomada pelo executor.

## Validação e situação local

Migrations aditivas da DAN-41: `0023_substituicao_admin`,
`0024_substituicao_criacao_incerta`, `0025_substituicao_confirmacao_auth`.
As duas tabelas novas têm RLS sem policies. Na revisão da entrega, as migrations
estavam aplicadas somente em `dev`/`test`. Após a aprovação de 30/10/2026, o usuário
autorizou sua aplicação em `public` no Supabase e o merge na `main`; resultados e
verificações da finalização ficam na
[DAN-41](https://linear.app/danilown/issue/DAN-41/adm-015-substituicao-do-admin-unico).

Em 30/10/2026, por autorização específica do usuário, foi criado
`cifra-dan41-postgres` (Supabase PostgreSQL 17, `127.0.0.1:55322`) com as
credenciais locais de teste e removido `cifra-dan57-postgres`. Migrations e seed
foram inicialmente aplicados no schema `test`, com dados sintéticos e Auth
simulado. O seed não cria usuários/Admin.

Na continuação do mesmo dia, o usuário solicitou concluir os testes necessários.
As 25 migrations e o seed foram aplicados também em `dev`. O Auth real local
usa `supabase/gotrue:v2.197.0`, banco dedicado `cifra_dan41_auth_v2` no mesmo
Docker e gateway HTTP local, sem envio de e-mail. A configuração de desenvolvimento
usa somente credenciais locais. Durante o ensaio, o ambiente compartilhado e seu
`public` foram preservados.

O ensaio no navegador confirmou e-mail ocupado, temporária inválida, entrada
restrita sem acesso ao ERP, reemissão com invalidação da senha/sessão anterior,
cancelamento com exclusão da identidade própria e nova preparação sem recarregar.
O usuário executou a definição da senha, a confirmação de posse e o novo login,
conforme a política da ferramenta de navegador. O agente verificou o dashboard
e a listagem como sucessor, o bloqueio da sessão e do novo login do anterior,
o HTTP 403 administrativo para a conta regular e as evidências no banco/Auth.

A conferência final registrou exatamente um Admin ativo, anterior histórico
inativo, sucessor sem funcionário/perfis, sessões anteriores/restritas removidas,
auditoria `ALTA` única e marcador da tentativa de senha coincidente no Auth.
Comparação antes/depois preservou conta regular, funcionário, vínculo e perfil.
Os 155 testes automatizados, lint, typecheck e build da entrega anterior continuam
válidos; não houve alteração de código de produção neste complemento de validação.
O Chrome exibiu aviso de hidratação por atributo extra `cz-shortcut-listen` no
`body`, ausente no HTML do servidor e no código do projeto, compatível com
injeção por extensão. Não houve alteração das extensões nem falha funcional do fluxo.

Os testes da troca verificam constraints diferidas em savepoints e desfazem a
transação externa da fixture, sem desabilitar o guard do último Admin. Testes
separados usam duas conexões reais para disputar o mutex/índice e verificar que
atualizações comuns do Admin não aguardam o mutex da transferência.

Roteiro manual executado em `dev`, com contas sintéticas:

1. Com o Admin atual, preparar uma candidatura e copiar a temporária. Conferir
   prazo e confirmação do e-mail; tentar conta já ocupada deve ser rejeitado.
2. Em outro contexto do navegador, entrar com a temporária, conferir que somente
   a tela restrita é acessível, informar senha definitiva e confirmar a posse.
3. Conferir encerramento das sessões anteriores, novo login do sucessor, Admin
   anterior inativo, auditoria e preservação de conta regular/históricos.
   Repetir também reemissão e cancelamento antes da confirmação.
