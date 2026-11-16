# DAN-62 — Regressão de Administração

Execução iniciada em 13/11/2026, retomada em 16/11/2026; base `main`/`origin/main`
`0e42e3d` conferida no remoto na execução inicial.
Branch `codex/dan-62-regressao-admin`. Estado em 16/11:
**TESTES_LOCAIS_APROVADOS — commits autorizados, publicação pendente**.

## Contrato e ambiente

Plano aprovado nesta conversa e salvo em `docs/plan/DAN-62-regressao-admin.md`
(diretório ignorado pelo Git, conforme configuração existente). A issue foi
relida antes da execução. A aprovação limita a regressão ao módulo entregue:
DAN-48 arquivada, produtor de desligamento RH e DAN-32/DAN-60 canceladas ficam
fora. Nenhuma alegação de validação ponta a ponta do produtor RH.

Docker local disponível: PostgreSQL 17, GoTrue, gateway e Mailpit. Prisma
confirmou 31 migrations em dia em `dev` e `test`, banco `postgres`,
`127.0.0.1:55322`. Nenhuma migration aplicada. Integrações usam a configuração
TEST, um worker, sem paralelismo entre arquivos. UI usa `http://127.0.0.1:3100`
com Auth local. Produção não consultada. SMTP externo não acionado.

## Matriz de validação

Estado consolidado em 16/11: login com e-mail novo e senha definitiva da fixture,
troca obrigatória e recuperação do Admin até liberação operacional confirmados.
Perfil de recuperação concedido à fixture foi removido ao final, conforme
autorização. Novo login do Admin recuperado confirmado em 16/11. Substituição
autorizada concluída, com novo login do sucessor, acesso administrativo e banco/Auth
conferidos; tentativa de novo login do Admin anterior recusada genericamente.
A mensagem não distingue falha de credencial de conta inativa. Reconciliação
e falhas parciais têm cobertura automatizada com PostgreSQL real e Auth simulado;
não houve ensaio ponta a ponta de reconciliação no navegador. O plano não exige
injetar manualmente cada falha no Auth real. Notas de handoff abaixo são histórico,
não substituem este estado consolidado.

| Fluxo/regra | Cobertura existente | Conferência manual nesta execução | Resultado |
| --- | --- | --- | --- |
| Acesso exige permissão no servidor | `src/modules/auth/authorization/`, `tests/integration/auth/authorization.test.ts` | Regular sem navegação Admin acessa `/administracao` e `/administracao/usuarios` diretamente | Bloqueio preservado; apresentação corrigida e revalidada, ver A1 |
| Admin ativo independe de perfil | Autorização e sessões | Login com fixture Admin local, dashboard e navegação | Passou no navegador interno em background |
| Usuários e último login | `usuarios.service.test.ts`, `tests/integration/auth/ultimo-login.test.ts` | Lista de 6 usuários; detalhe Admin; mesma data de último login; legado “Indisponível” | Consulta passou |
| Criação exige funcionário/e-mail e preserva cancelamento | `criar-usuario.service.test.ts`, integração `admin/criar-usuario.test.ts` | Formulário inválido/cancelamento; criação da fixture, reemissão, consumo e troca obrigatória | Passou; novo login com definitiva confirmado em Acesso pendente, sem perfil |
| Perfis/permissões e status | Integrações `admin/perfis.test.ts`, `usuario-perfis.test.ts`, `usuario-status.test.ts` | Fixture DAN-62: atribuir/remover Consulta Licitações, inativar/reativar | Passou com prévia de impacto, transições e auditoria conferidas |
| E-mail, senha, recuperação/substituição e reconciliação | Integrações `admin/usuario-email.test.ts`, `usuario-senha.test.ts`, `recuperacao-admin*.test.ts`, `substituicao-admin*.test.ts`, `reconciliacao.test.ts` | E-mail sincronizado; login/troca da fixture; recuperação, novo login do Admin e substituição com login do sucessor | Banco/Auth e sessões conferidos; tentativa de novo login do anterior recusada genericamente; falhas parciais/reconciliação cobertas automaticamente |
| Dashboard e isolamento de fontes | Integração `admin/dashboard.test.ts` | 6 usuários (5 ativos/1 inativo), 3 pendências, 40 eventos/23 alta criticidade exibidos | Renderização passou; totais não confrontados com SQL nesta rodada |
| Auditoria/retenção | Integrações `admin/auditoria*.test.ts`, `retencao.test.ts` | 78 eventos, navegação da página 1 para 2 de 4; política Indefinido/Novos registros | Consulta/paginação passaram; política não alterada |
| Pendências, comentários, resolução e reabertura | Integração `admin/pendencias.test.ts` | Fixture própria: comentário, resolução, reabertura e atribuição | Passou após correção A4; oito anteriores preservadas em status/versão |
| Secrets sem exposição | Integrações `admin/secrets.test.ts`, `smtp-secret.test.ts` | SMTP mostra metadados (Validada, versão 2), campo novo vazio; ativação desabilitada sem confirmação | Consulta passou; sem substituir/validar credencial ou acessar SMTP externo |
| Notificações, destinatários, repetição e reenvio | Integrações `admin/notificacoes.test.ts`, `eventos-notificacao.test.ts`, `entregas-notificacao.test.ts`, `notificacao-locks-concurrency.test.ts` | Filtro Falha vazio; Todos retorna 3 entregas; detalhe de Aguardando envio não oferece reenvio. Central com 3 avisos, 1 novo, sem credenciais | Consulta passou; falha inicial de retomada não reproduzida na nova suíte completa, ver A3; nenhum envio externo |
| Banco: constraints, transações, último Admin | `database/core-constraints.test.ts`, `admin/substituicao-admin.test.ts` e concorrência | Status das migrations em dev/test | Migrations em dia; nova suíte de integração completa passou 351/351 |

## Comandos e evidências

Logs locais temporários copiados para `coverage/dan-62-evidence/` (ignorado pelo
Git); não contêm dump de `.env`. O build removeu a pasta inicial `.next` antes
da segunda cópia do log unitário completo: a cópia preservada é parcial, e os
totais finais abaixo foram confirmados no retorno do processo e na leitura do
log antes do build. A síntese durável não depende desses arquivos temporários.

Primeira rodada (histórico preservado):

| Comando | Resultado |
| --- | --- |
| `npm run local:status` | Containers disponíveis |
| `npm run db:dev:status` | 31 migrations em dia; exit 0 |
| `npm run db:test:status` | 31 migrations em dia; exit 0 |
| `npm run test:local-config` | 19 passaram, 0 falhas; exit 0 |
| `npm run lint` | Passou; exit 0 |
| `npm run typecheck` | Passou; exit 0 |
| `npm run test -- --maxWorkers=2` | Exit 1: 1.218 passaram, 5 falharam (178 arquivos passaram, 3 falharam); 925,16 s |
| `npm run test:integration` | Exit 1: 350 passaram, 1 falhou (46 arquivos passaram, 1 falhou); 666,45 s |
| `npm run test:integration -- tests/integration/admin/entregas-notificacao.test.ts -t 'falha de auditoria após aceitação'` | Exit 0: 1 passou, 15 não selecionados; 9,82 s. Não elimina a falha original |
| `npm run test -- src/modules/admin/pendencias/components/pendencias-page.test.tsx src/modules/licitacoes/contratos/components/contrato-form.test.tsx src/modules/licitacoes/contratos/components/contrato-edit-content.test.tsx --maxWorkers=1` | Exit 0: 16 passaram em 3 arquivos; 36,47 s. Não elimina as falhas da suíte completa |
| `npm run build:dev` | Passou, exit 0; compilação em 41 s, tipos em 32,8 s e 51 páginas geradas. Servidor dev interrompido antes e reiniciado depois (Ready em 2,6 s) |

Continuação, sem integração e suíte unitária ampla concorrentes:

| Comando | Resultado atual |
| --- | --- |
| `npm run test -- --maxWorkers=2` | Exit 0: 1.229 testes, 182 arquivos, 736,75 s; antes de A4 |
| `npm run test:integration` | Exit 0: 351 testes, 47 arquivos, 160,58 s |
| Integração dirigida SMTP com `--silent=false --reporter=verbose` | Exit 0: 1 selecionado; recuperar 417 ms sem erro |
| Testes da rota de pendências e `pendencias-page.test.tsx`, `--maxWorkers=1` | RED: 2 falhas novas/5 aprovados; GREEN após A4: 14 aprovados em 2 arquivos |
| `npm run lint` / `npm run typecheck` | Exit 0 em ambos após A4 |
| `npm run build:dev` | Exit 0 após A4; compilação 27,1 s, tipos 28 s, 52 páginas |

A primeira rodada apenas executou as suítes existentes. Depois foram autorizadas
as correções A1 e A4, com TDD descrito abaixo. Nenhuma expectativa foi enfraquecida
nem timeout ampliado para obter aprovação.

## Revisão independente preliminar

Revisor separado `/root/review_admin`, somente leitura, sem acesso a credenciais,
banco ou execução concorrente das suítes. Cobertura dirigida: autorização e
sessões, status/perfis/e-mail/senha, recuperação, reconciliação, secrets,
notificações por destinatário, logging/correlation, auditoria e migrations
0023/0025. Não é auditoria exaustiva nem prova de ausência de vulnerabilidades.

Revisão documental da primeira rodada do working tree, pelo mesmo revisor:
**NEEDS_WORK mantido, entrega não aprovada**. Conferidos os quatro diffs e este
relatório novo, integração, repetições dirigidas e build nos logs disponíveis.
Totais da suíte unitária ampla dependem do retorno de ferramenta preservado
pelo executor, não da verificação independente do arquivo completo perdido.
Não houve apontamento adicional de correção documental.

Na reavaliação da continuação, o revisor confirmou o diagnóstico SMTP e a
correção A4 sem bloqueadores no patch. Solicitou distinguir resultados antigos
dos atuais, atualizar inventário/minuta de commits e identificar esta revisão
anterior como histórica. Ajustes incorporados; NEEDS_WORK mantido pelos cenários
manuais críticos ainda pendentes. A revisão não aprova a entrega completa.

### A1 — Recusa administrativa vira erro global (médio, preexistente)

Reprodução: sessão regular local sem permissão, abrir `/administracao`.
Observado: “This page couldn’t load”, digest `632388077`; servidor registra
`AuthorizationError: Acesso não autorizado.`. Nenhum dado administrativo liberado.
`src/app/(private)/administracao/page.tsx` chama o guard antes de Suspense;
`src/modules/admin/page-correlation.ts` relança o erro sem fronteira específica.
O teste do guard confirma rethrow, não cobre experiência da página.
Após autorização específica do usuário, o helper passou a redirecionar somente
`ACCESS_DENIED` para `/administracao/acesso-negado`. A página estática preserva
o layout privado, explica a recusa em português e oferece retorno ao dashboard.
Permissões, serviços e APIs não foram alterados. Recuperação/substituição usam
guards diretamente e recusas tardias após o primeiro guard não são cobertas.

TDD: `page-correlation.test.ts` falhou antes da implementação (1 falha esperada,
4 aprovações, `access-red.log`). Após a mudança, helper e página passaram em
8/8 testes (`access-green.log`, 9,03 s). A integração existente de autorização
passou em 8/8 (`access-integration.log`, 2,98 s). Lint e typecheck passaram.
Logs locais em `coverage/dan-62-evidence`, ignorados pelo Git.
Revisão independente do patch e dessas evidências não encontrou defeito
bloqueador no escopo; confirmou guard inalterado e interrupção antes da consulta.
Isso não aprova a regressão completa nem resolve A3.

Pré-condição do ensaio visual: a senha da fixture regular configurada no `.env`
foi recusada em duas tentativas. Com autorização específica posterior do usuário,
somente a senha de `regular.local@cifraengenharia.com.br` foi sincronizada com o
valor configurado, via Admin API do Auth Docker local. Nenhum segredo foi exibido
ou persistido no relatório; perfis e permissões não foram alterados. A operação
não valida o fluxo de recuperação administrativa da aplicação.

Revalidação no navegador interno do Codex, em background, com servidor local:
Admin acessou dashboard e listagem (6 usuários); regular autenticou após a
sincronização da fixture e foi redirecionado nas duas URLs protegidas para a
página em português, sem dados administrativos. O retorno ao dashboard geral
funcionou com Enter. Sem sessão, a nova rota direcionou para login. Evidência
visual: `coverage/dan-62-evidence/acesso-negado.png` (arquivo local ignorado).
`npm run build:dev` passou novamente: compilação 91 s, TypeScript 66 s,
52/52 páginas; log `access-build.log`. Servidor dev restaurado após o build.
Naquele momento, as suítes amplas ainda não haviam sido reexecutadas após A1.
A continuação e os limites de interpretação dos resultados estão em A3.

### A2 — Referências de auditoria sem limite (risco de volume preexistente)

`src/modules/admin/auditoria/consulta.repository.ts:90` monta referências com
três consultas `findMany distinct` sem limite/período. Eventos são paginados e
exportação é limitada, mas essas referências crescem com o histórico.
Não houve teste de carga; não classificar como lentidão medida nem regressão
introduzida nesta issue. Propor avaliação separada, sem refatoração oportunista.

## Entrega e pendências

### A3 — Histórico de instabilidade e nova execução sem falhas

Unitários: três casos de `contrato-form.test.tsx` (preservação após falha,
remoção/desfazer/salvar e erro com foco), um de `contrato-edit-content.test.tsx`
(reabrir edição e salvar) e um de `pendencias-page.test.tsx` (consultar detalhes
sem ações de resolução). O retorno final inclui timeout da Testing Library;
não há diagnóstico completo de todos os casos. Código e testes não foram
alterados pela DAN-62: são falhas observadas na base, não regressões de código
introduzidas por esta tarefa.
Os três arquivos passaram em nova execução com um worker (16 testes), sem
mudanças em código/testes. A suíte ampla teve dois workers e foi executada
enquanto integração e verificações de qualidade também estavam ativas. Isso é
um fator possível de contenção, não causa comprovada nem aprovação da suíte.

Integração: `entregas-notificacao.test.ts:630`, segunda chamada de `processar()`
após simular falha de auditoria, rejeitou com “Processamento de notificações
indisponível.”. Esperado: recuperar como `FALHA/INTERROMPIDA` sem repetir envio.
O caso isolado passou sem alterações, portanto permanece instabilidade aberta.
A revisão identificou hipótese de prazo transacional (maxWait 500 ms,
statement_timeout 1.000 ms, transação 1.500 ms), ainda não comprovada pelo código
sanitizado da rejeição. Não aumentar timeout nem aprovar a retomada apenas pela
reexecução verde. Próximo diagnóstico: capturar somente nome/código sanitizado
da falha e duração de adquirir/recuperar/reservar, sem argumentos ou segredos.

Continuação: a suíte unitária completa passou em **1.229/1.229 testes, 182
arquivos, 736,75 s**, com `--maxWorkers=2`, antes da adição dos testes de A4.
A suíte completa de integração foi iniciada somente depois e passou em
**351/351 testes, 47 arquivos, 160,58 s**, sem unitários/build concorrentes.
O navegador e a preparação leve de fixtures dev ocorreram durante parte dessas
execuções; não se afirma máquina exclusivamente dedicada aos testes.
Logs completos: `unit-isolated.log` e `integration-isolated.log`.

O teste SMTP recebeu observação do método real `recuperar`, sem substituir
resultado/erro nem modificar os prazos. Execução dirigida com `--silent=false
--reporter=verbose` passou (1 selecionado, 15 não selecionados); a recuperação
durou **417 ms**, sem erro (`smtp-diagnostic.log`). O diagnóstico imprime somente
estágio fixo, booleano, duração e código pela allowlist existente. Não cobre
falhas em adquirir/reservar. A revisão independente confirmou essa limitação.
Os avisos de depreciação do pg sobre consultas concorrentes permanecem no log.

Classificação: falhas anteriores não reproduzidas nesta rodada; contenção é
hipótese plausível, não causa demonstrada. Nenhuma correção funcional de SMTP
ou dos componentes de contratos/pendências foi realizada por essas falhas.
Não declarar estabilidade garantida nem apagar o histórico anterior.

### A4 — POST de pendências recusado atrás do gateway (corrigido)

Com Admin local em `http://127.0.0.1:3100/administracao/pendencias`, registrar
comentário na fixture retornou 403, “Origem da requisição não autorizada”,
correlação `99723f79-494f-45b3-a035-111715d4c2c8`. Texto digitado foi preservado,
sem gravação. A rota comparava `Origin` com a URL interna recebida pelo Next.
Evidência: `pendencia-origem-negada.png`.

RED: dois testes novos falharam (origem pública legítima recebeu 403; origem
externa coincidente com a URL recebeu 200), cinco anteriores passaram.
Após autorização específica, a rota passou a comparar com `getAppUrl().origin`,
mesmo padrão de Secrets. Permissão `admin.pendencias.resolver`, serviço e JSON
foram preservados; teste adicional cobre origem ausente. GREEN: **14 testes
em dois arquivos**, 12,05 s (`origin-red.log`, `origin-green.log`). A revisão
independente de segurança não encontrou bloqueador; configuração inválida falha
fechada e cabeçalhos encaminhados não escolhem a origem confiável.
Não houve teste de exploração contra ambiente remoto.
Após A4, `npm run lint`, `npm run typecheck` e `npm run build:dev` passaram
novamente (logs `final-lint.log`, `final-typecheck.log`, `final-build.log`).
O build gerou 52/52 páginas; servidor dev interrompido somente durante o build
e restaurado depois. A suíte unitária ampla antecede A4; após a correção foram
executados os 14 testes dirigidos, sem repetir os 1.229 testes anteriores.

### Continuação manual em Docker/dev

Com autorização específica, foram criados funcionário sintético com vínculo
ativo e usuário `dan62.regressao@cifraengenharia.com.br` pela UI. Criação sem
perfil resultou em AGUARDANDO_ACESSO e emissão única de temporária, sem captura
da credencial em evidências. Atribuir Consulta Licitações apresentou impacto
e tornou o usuário ATIVO; inativar com opção de encerrar sessões e reativar
passaram. Remover o último perfil apresentou perda das três permissões e
retornou a AGUARDANDO_ACESSO. E-mail alterado pela UI para
`dan62.regressao.novo@cifraengenharia.com.br`.

Conferência read-only em dev/Auth: mesmo endereço novo nos dois destinos;
operação CONCLUIDA, uma tentativa Auth e uma banco, nenhuma compensação;
versão 6, sem perfis, bloqueio técnico falso, troca obrigatória verdadeira e
zero sessões. Auditoria registra criação, atribuição/remoção, status e e-mail.
Não houve sessão anterior nessa fixture: zero sessões não comprova encerramento
de uma sessão ativa. Login com endereço novo e troca obrigatória permanecem
pendentes, assim como recuperação/substituição completas e falhas parciais manuais.

A consulta de perfis apresentou 404 HTML no servidor dev, também reproduzido
por navegação direta ao endpoint; a rota existia no código e no build.
Reiniciar somente o processo Next restaurou 200 sem mudança de aplicação.
Classificado como impedimento transitório do servidor dev, causa não comprovada.

Pendência sintética própria: comentário após A4 passou; resolução preservou o
registro e reabertura criou sucessor ABERTA com contador zero, sem datas de
ocorrência, vinculado ao anterior RESOLVIDA. Atribuição ao Admin passou.
Conferência encontrou históricos CRIACAO/COMENTARIO/RESOLUCAO no anterior e
REABERTURA/ATRIBUICAO no sucessor, com auditorias correspondentes.
As oito pendências anteriores preservaram ID, versão e status; isso não é
comparação integral de todas as colunas/tabelas. Fixtures mantidas para revisão.
Evidências locais: `manual-check.json`, `fixture-usuario-validada.png` e
`pendencia-reaberta-validada.png`. Nenhum envio SMTP externo.

Na primeira rodada, validação visual realizada no navegador interno do Codex em background após
interrupção da tentativa inicial de controle de janela. Login Admin e consultas
comprovados; criação efetiva, troca de e-mail com novo login, alteração de
status/perfis, recuperação/substituição completa e mutações de pendências ainda
não executados nesta rodada. Nenhum cadastro manual foi editado pela navegação;
o login atualizou sessão/último login conforme o fluxo normal. Não houve
comparação integral de hashes de dev antes/depois nesta execução.
Substituição apenas consultada (candidatura anterior cancelada) e formulário
vazio recusado; nenhuma nova credencial emitida. Operações protegidas precisam
de autorização específica e alterações de senha pelo navegador exigem handoff
conforme a política da ferramenta. SMTP externo segue fora do ensaio autorizado.

Sem commits, push, PR, alteração do Linear, deploy ou acesso a produção.
`git diff --check` passou. Além dos cinco documentos da regressão, a correção
autorizada alterou o helper e seu teste, adicionou página estática e teste de
integração da página com o helper, e atualizou o contrato de autorização.
A continuação também alterou a rota de pendências/seus testes e o contrato da
central, além do diagnóstico de integração SMTP. São 14 arquivos versionáveis
no total, incluindo os três arquivos novos; o plano local segue ignorado.
O conjunto ultrapassa cinco arquivos pelas responsabilidades distintas do
relatório, rastreabilidade, contrato, implementação e testes, conforme explicado.
Plano local ignorado foi mantido porque há validações pendentes.
Revisão do working tree é preliminar; auditoria do histórico real somente
após commits autorizados.
Aprovação humana dos testes e autorizações específicas continuam necessárias.

### Próximos passos e minuta de commit (não criado)

### Retomada dos fluxos de autenticação — 13/11/2026

Nova execução dirigida de `npm run test:integration --` com os arquivos
`usuario-senha.test.ts`, `recuperacao-admin.test.ts`,
`recuperacao-admin-concurrency.test.ts`, `substituicao-admin.test.ts` e
`substituicao-admin-concurrency.test.ts`: **33 testes em cinco arquivos passaram**,
exit 0, 13,25 s. Log local `auth-continuation-integration.log`; aviso de
depreciação do pg permanece. Esses testes não substituem o ensaio manual com Auth.

No navegador em background, sessão do Admin válida, candidatura anterior
cancelada e fixture DAN-62 em AGUARDANDO_ACESSO, sem perfis e último login
indisponível. Preparado o diálogo de redefinição somente dessa fixture, com
motivo sintético, sem confirmar emissão. Solicitada intervenção do usuário para
emitir/copiar a temporária e entrar até a tela de troca obrigatória. A definição
e submissão da senha definitiva cabem ao usuário pela política do navegador.
A aba foi exibida exclusivamente para esse handoff. Recuperação e substituição
efetivas do Admin ainda não foram realizadas nesta retomada; destino SMTP deve
ser conferido antes da recuperação, que dispara tentativa de entrega.

### Histórico dos handoffs de autenticação

Preparação adicional da recuperação: sessão Admin local confirmada na listagem.
Conferência, sem salvar, da atribuição do perfil existente Recuperação do Admin
à fixture DAN-62 mostrou somente `admin.usuarios.redefinir_senha_admin` e
status previsto ATIVO. Solicitada autorização específica para atribuir e remover
ao final, preservando a fixture anterior DAN-38. Evidência local:
`recuperacao-perfil-aprovacao.png`. Nenhuma concessão efetivada nessa preparação.
Após autorização explícita, a atribuição foi confirmada pela UI: fixture ATIVO,
perfil Recuperação do Admin e mensagem “Perfis atualizados.”. Evidência:
`recuperacao-perfil-atribuido.png`. Remoção ao término do ensaio também autorizada
e ainda pendente. Login da fixture preparado para o usuário; recuperação do
Admin ainda não emitida.
Após login da fixture, menu administrativo apresentou somente Recuperar Admin.
Abertura direta de `/administracao/usuarios` e `/administracao` retornou Acesso
negado, enquanto `/administracao/recuperar-admin` abriu o formulário autorizado.
Consulta read-only confirmou fixture ATIVO com último login operacional registrado;
antes da emissão existe exatamente um Admin ativo, obrigação de troca falsa e
14 snapshots de sessão desse Admin. Evidência `admin-recovery-before.json`.
Formulário deixado para intervenção do usuário na emissão e consumo da temporária,
sem captura de senha. Evidência `recuperacao-admin-handoff.png`.
O usuário emitiu a temporária e entrou como Admin. Navegador confirmou troca
obrigatória e recusou navegação direta à listagem, retornando à mesma tela.
Conferência read-only: um Admin ativo com obrigação verdadeira; nova temporária
USADA e HMAC nulo; somente uma sessão atual e nenhuma iniciada antes da última
emissão (havia 14 snapshots antes). Um evento ADMIN_RECUPERADO obrigatório foi
encontrado para esse Admin e a fixture executora. Isso confirma remoção dos
snapshots anteriores, sem alegar teste de reutilização de cada cookie antigo.
Evidências: `admin-recovery-after.json`, `admin-recuperado-restrito.png`.
Definição da senha definitiva do Admin permanece em handoff; envio externo e
conclusão da recuperação ainda não declarados validados.
Após definição da senha pelo usuário, dashboard e página Substituir Admin
abriram normalmente. Consulta confirmou obrigação de troca removida, um Admin
ativo e nenhuma sessão anterior à emissão. Novo login com a definitiva do
Admin ainda não foi observado pelo agente; entrega externa permanece excluída.
Perfil Recuperação do Admin removido da fixture conforme autorização: UI
confirmou AGUARDANDO_ACESSO, sem perfil, preservando último login do ensaio.
Evidência `recuperacao-perfil-removido.png`.
Formulário de substituição preenchido com `dan62.admin@cifraengenharia.com.br`,
sem submissão, para confirmação específica e handoff. A conclusão inativará
o Admin local anterior; não se presume restauração automática da conta anterior.
Evidência `substituicao-admin-preparada.png`.

Após o usuário concluir emissão e login da fixture, o navegador confirmou
`/trocar-senha-obrigatoria`. Tentativas de abrir diretamente `/` e
`/administracao/usuarios` retornaram à troca obrigatória, sem conteúdo
operacional. Evidência local: `troca-obrigatoria-restrita.png`, campos vazios.
Definição da senha definitiva permanece em handoff com o usuário; ainda não
se afirma conclusão da troca ou novo login com a definitiva.

Na sequência, o usuário concluiu a definição da senha e o navegador exibiu
`/acesso-pendente`. Consulta read-only em Docker/dev confirmou obrigação de
troca removida, temporária USADA com HMAC nulo e anterior INVALIDADA também
sem HMAC. Auditoria TROCA_SENHA_OBRIGATORIA presente. Status permanece
AGUARDANDO_ACESSO e último login nulo, conforme ausência de acesso operacional.
Evidências: `password-check.json` e `senha-concluida-acesso-pendente.png`.
Novo login com a senha definitiva foi preparado para execução pelo usuário;
ainda não foi observado. Nenhuma senha foi coletada ou registrada pelo agente.

O usuário realizou novo login com a definitiva e o agente confirmou novamente
`/acesso-pendente`. Consulta local preservou obrigação falsa e último login nulo.
Conferida configuração dev: envio de e-mail desativado e host SMTP vazio; nenhum
envio externo foi executado. Preparado login do Admin local para continuar os
ensaios; recuperação/substituição ainda não executadas. A tentativa de carregar
o parser de configuração no runtime do navegador falhou antes de ler credenciais;
solicitado login pelo usuário, sem alteração de configuração ou senha.

- Preservar diagnóstico sanitizado para eventual recorrência das falhas; suítes
  completas passaram na continuação, sem comprovação da causa anterior.
- A1 corrigido no escopo do helper compartilhado, com conferência visual e build
  aprovados; preservar os limites de cobertura descritos acima.
- Login/troca da fixture, recuperação e substituição autorizada concluídos nos
  limites registrados. Consolidar suíte final e revisão; preservar fixtures.
- Quando as validações terminarem, remover somente o plano DAN-62 e atualizar
  este relatório. Minuta sem hashes: `fix(admin): trata recusas e origem publica (DAN-62)`
  para correções e seus testes; `test(admin): registra diagnostico de retomada (DAN-62)`
  para observação SMTP; `docs(admin): registra regressao e evidencias (DAN-62)`
  para contratos e resultados. Guards/rota e relatório são os pontos críticos.
- Não há PR completo pronto: revisão humana e cenários críticos pendentes impedem
  Ready for Review/Finished. A publicação no Linear permanece não autorizada.

## Reavaliação em 16/11/2026

Docker local disponível; servidor Next estava parado e foi iniciado em background
com `node scripts/run-next.mjs dev`, sem alteração de configuração ou migrations.
Navegador interno chegou ao login; solicitado novo login do Admin ao usuário.

`npm run test:integration -- tests/integration/admin/reconciliacao.test.ts
tests/integration/admin/usuario-email.test.ts`: **30 testes, dois arquivos,
exit 0, 17,33 s**. Log local `reconciliacao-2026-11-16.log`. Cobertura inclui
rollback de auditoria, retomada sem duplicação, incerteza de escrita, marcadores,
unicidade e concorrência; Auth simulado e PostgreSQL local real no schema test.

Revisor independente reavaliou somente código/evidências, sem executar testes ou
acessar credenciais: nenhum novo bloqueador no patch A1/A4/diagnóstico SMTP.
Solicitou consolidar matriz/histórico e precisar o snapshot da recuperação.
O arquivo `admin-recovery-after.json` foi atualizado após a conclusão e comprova
obrigação **falsa**; o estado intermediário **verdadeiro** foi observado no retorno
da consulta anterior e na tela restrita, não no conteúdo atual desse arquivo.
Correções documentais incorporadas. A ausência de injeção manual de cada falha
no Auth real não é requisito novo de aceite. Substituição manual ainda pendente;
revisão preliminar mantém NEEDS_WORK, sem aprovação de entrega ou produção.

Após intervenção do usuário em 16/11, novo login do Admin recuperado confirmado
no dashboard e na página protegida de substituição. Formulário novamente
preenchido com `dan62.admin@cifraengenharia.com.br`, sem submissão, aguardando
autorização específica. Evidência `substituicao-2026-11-16.png`.
Em seguida o usuário autorizou explicitamente candidatura e substituição local
por `dan62.admin@cifraengenharia.com.br`, ciente da inativação de `admin.local`
e ausência de restauração automática. Preparação/entrada da candidatura em
handoff; ainda não se afirma emissão ou troca concluída. Baseline read-only
em `transfer-before.json` preserva campos selecionados de usuários/perfis e
operações, sem credenciais, para comparação posterior.
Usuário preparou a candidatura e entrou com temporária. Navegador confirmou
`/assumir-administracao`; abrir diretamente `/administracao/usuarios` ou `/`
retornou à tela restrita, sem conteúdo operacional. Conferência read-only:
operação PRONTA, geração 1, credencial consumida e HMAC nulo, sucessor ainda
nulo; `admin.local` permanece o único Admin ativo e a candidatura ainda não é
um usuário local. Snapshot `transfer-candidate.json` e imagem
`candidatura-restrita.png`. Definição de senha/posse pendente de intervenção.

Usuário concluiu senha/posse e novo login do sucessor. Agente verificou dashboard
e listagem administrativa: `dan62.admin` ATIVO, `admin.local` INATIVO. Operação
CONCLUIDA, exatamente um Admin ativo, sucessor sem funcionário/perfis, zero
sessões locais do anterior e zero sessões restritas da candidatura. Auditoria
SUBSTITUICAO_ADMIN única de criticidade ALTA, além de criação/emissão/uso.
E-mail e marcador da tentativa de senha coincidem no Auth local. Comparação com
baseline preservou campos selecionados (id/e-mail/status/tipo/funcionário/versão)
das seis outras contas e todos os vínculos usuário-perfil; não é comparação de
todas as tabelas/colunas. Evidências `transfer-after.json`, `transfer-auth.json`,
`substituicao-concluida.png`. Nenhuma restauração do Admin anterior executada.
Novo login do anterior preparado para o usuário, sem redefinição de credenciais.
Usuário tentou a senha definitiva que informou ter usado antes da substituição;
agente observou recusa genérica no login, sem acesso operacional. Essa mensagem
também cobre falha de credencial (`login.service.ts`), portanto a UI isolada não
prova que o Auth aceitou a senha nem identifica a causa. Conta anterior INATIVO
e zero sessões são confirmados no banco; proteção específica também tem cobertura
automatizada. Nenhuma senha redefinida. Evidência `admin-anterior-login-recusado.png`.

Revisão independente das evidências finais de substituição não identificou nova
lacuna material além do handoff (agora observado) e da suíte unitária completa
em curso. Ajustada a lista operacional que ainda tratava login/substituição como
não realizados. Revisão continua preliminar, sem commits/histórico final.
Na reavaliação desse limite, revisor considerou o cenário suficientemente coberto
pela recusa observada, inatividade/zero sessões e testes específicos
`session-access.service.test.ts` (desconecta inativo) e `candidate-access.test.ts`
(Admin histórico não ganha acesso pela candidatura). Sem lacuna material adicional;
parecer condicionado à aprovação da suíte completa em curso. Não requer coleta
ou redefinição de senha. Risco de volume A2 e histórico A3 permanecem explícitos.
`main` local e remoto conferidos novamente em 16/11, ambos `0e42e3d`; isso não
substitui a auditoria final `main..HEAD` após commits autorizados.

## Fechamento da validação local — 16/11/2026

`npm run test -- --maxWorkers=2` passou após todas as correções: **1.232 testes,
182 arquivos, exit 0, 404,85 s**, log `unit-final-2026-11-16.log`. Aviso jsdom
“Not implemented: navigation to another Document” não causou falha. A execução
não concorreu com integração/build. O histórico de instabilidade não foi apagado.
Integração completa anterior: 351/351; dirigidas posteriores de autenticação
33/33 e e-mail/reconciliação 30/30. Local-config 19/19, lint, typecheck e build
aprovados nas rodadas registradas; nenhum código funcional mudou depois desses
checks. `git diff --check` passou. Parecer independente condicionado à suíte
foi satisfeito, sem bloqueador material identificado no escopo revisado.

Plano local DAN-62 removido após concluir implementação/validações, conforme
ciclo de planos do projeto; decisões e evidências preservadas neste relatório
e nos contratos atualizados. Nenhum outro plano removido.

Riscos residuais: consultas de referências de auditoria sem limite (A2, sem
lentidão medida), causa das instabilidades anteriores não demonstrada (A3),
limite da recusa genérica do login anterior. SMTP externo não ensaiado; testes
automatizados simulam envio. Exclusões aprovadas de RH/DAN-48/DAN-32/DAN-60
permanecem. Não há pendência crítica identificada dentro do escopo validado.

Próximas etapas: aprovação humana dos testes locais e autorização específica
para três commits da minuta (correções com testes; diagnóstico SMTP; documentação).
Depois, auditoria do histórico/diff completo antes de push/PR autorizados.
Sem commits, push, PR, Linear, merge, migrations ou publicação neste fechamento.

## Aprovação humana e preparação dos commits — 16/11/2026

Usuário aprovou os testes locais e autorizou os três commits propostos.
Correções e testes: `2f3cf64`; diagnóstico SMTP: `9c09a4b`. Este registro
compõe o terceiro commit, documental. Auditoria do histórico completo ocorrerá
após sua criação, sem presumir autorização de push, PR, merge ou produção.
