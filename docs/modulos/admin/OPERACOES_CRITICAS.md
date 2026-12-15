# Repetição segura das operações críticas — DAN-61

Escopo aprovado em 12/11/2026: alteração de e-mail, substituição do Admin,
reconciliação e entrega de notificações. Cada fluxo conserva seu mecanismo;
não há serviço genérico de idempotência nem mudança de banco nesta issue.

## Matriz dos contratos existentes

| Fluxo | Identidade e conteúdo associado | Autorização | Concorrência e resultado | Retomada |
| --- | --- | --- | --- | --- |
| Alteração de e-mail | `operacaoId`, usuário, executor, e-mail anterior/novo e versão | `admin.usuarios.editar`, inclusive na repetição | Mutex por usuário, reserva de endereço e operação persistida. Conteúdo incompatível gera conflito. | Resultado concluído retorna o e-mail da operação; compensação retorna erro controlado. Escrita incerta exige marcador coincidente no Auth antes de repetir/compensar. |
| Substituição do Admin | UUID da candidatura, Admin de origem e e-mail normalizado; ações posteriores usam UUID/versão | Admin ativo, revalidado no serviço e banco | Mutex de transferência, candidatura aberta única e reserva de execução. | Identidade Auth exige vínculo comprovado. Replay da preparação não recria identidade nem recupera senha; senha perdida exige reemissão explícita. |
| Reconciliação | UUID da tentativa, origem, operação, ação, executor e versão | Exclusiva do Admin ativo; resolver pendências não concede esse acesso | Compartilha os mutexes dos produtores; tentativa pendente não pode ser encoberta por outra chave. | Retorna/retoma a mesma tentativa. Prova externa precede nova escrita; resultado, desbloqueio, histórico e resolução são transacionais. |
| Notificações | Evento por UUID e tipo/alvo; entrega única por destinatário. Reenvio por UUID, entrega, executor, número da tentativa, conferência e aceite de risco | Produtor autoriza a origem; processador tem entrada interna protegida; consulta/reenvio usam permissão específica | Reserva global e da entrega, histórico por execução e autorização de uso único. | Reserva sem início volta à fila; tentativa iniciada interrompida fica incerta. Resposta atrasada não conclui execução substituída. Replay da autorização não agenda outra tentativa. |

O identificador de correlação serve ao rastreamento; uma nova requisição HTTP
pode ter outra correlação e continuar a mesma operação. Ele não substitui a
chave persistida. Expiração de candidatura/reserva não equivale à exclusão do
registro ou autorização para repetir um efeito externo.

Não se introduz prazo de retenção, limpeza ou expiração dos resultados nesta
entrega. Os registros existentes continuam preservados pelos próprios fluxos.

Fontes normativas: [alteração de e-mail](README.md#alteração-administrativa-de-e-mail--decisão-aprovada-em-28092026),
[substituição](../../autenticacao/SUBSTITUICAO_ADMIN.md),
[reconciliação](RECONCILIACAO_AUTH_BANCO.md) e
[notificações](NOTIFICACOES.md). Limites de tentativa, estados e provas continuam
definidos nesses contratos.

## Interfaces e limite da garantia

Os formulários impedem novo envio durante a espera e preservam a identidade da
solicitação após falha. No início da substituição, a Server Action passa a
devolver a chave e os dois endereços submetidos quando falha; o formulário os
reapresenta após o reset automático do React. Não utiliza o estado anterior do
cliente como autorização nem reapresenta senha de uma resposta anterior.
Ao iniciar com sucesso ou concluir o cancelamento, o fluxo continua preparando
uma nova chave para uma candidatura futura.

No SMTP, a garantia é contra duplicação local e repetição automática insegura.
Aceitação pelo servidor não comprova entrega na caixa. Reenvio manual de resultado
incerto continua exigindo conferência e aceite explícito do risco de duplicação
externa. A DAN-61 não transforma SMTP em entrega exatamente uma vez.

## Evidências automatizadas e roteiro local

- `tests/integration/admin/reconciliacao.test.ts`: produtor de e-mail perde
  resposta e consulta; reconciliação conclui/restaura; replay do produtor e da
  reconciliação preservam resultado, contadores, auditoria e histórico. Também
  prepara identidade pela reconciliação e retoma pelo produtor da substituição,
  sem recriar conta nem recuperar senha já emitida.
- `tests/integration/admin/entregas-notificacao.test.ts`: interrupção da tentativa,
  conferência e reenvio manual concluído, resposta antiga atrasada e repetição do
  evento/autorização sem sobrescrever o resultado nem enviar novamente.
- Suítes existentes de e-mail, substituição e entregas exercitam concorrência
  com conexões distintas, rollback de auditoria, unicidade e proteção de acesso.
  Novos cenários também verificam revogação da autorização antes do replay.
- Testes de interface dos quatro fluxos verificam bloqueio durante a espera e
  repetição da solicitação após falha. A ação e o formulário de substituição
  tiveram falhas reproduzidas antes da correção: chave trocada e campos apagados.

Integrações usam dados sintéticos no Docker/schema `test`, Auth/SMTP simulados
e suítes sequenciais. Simulações de perda de resposta não substituem a
conferência de Auth/Mailpit local em `dev`.

Roteiro manual (somente dados sintéticos locais):

1. Em Usuários, alterar e-mail e conferir novo login e histórico; em Substituir
   Admin, conferir preenchimento, espera e retomada. Não registrar senhas em
   evidências e não promover um sucessor apenas para conferir a preparação.
2. Em Pendências → Conferência de contas, usar uma operação sintética
   interrompida; concluir/restaurar e conferir que repetir mantém o resultado.
3. Em Entregas de notificações, conferir falha sintética incerta, autorizar uma
   tentativa e processar contra Mailpit. Repetir a consulta/processamento não
   deve gerar outro envio; histórico anterior permanece.

Execução e pendências da validação são registradas na DAN-61. Este documento
descreve cobertura e roteiro, não comprova publicação ou aprovação humana.

## Execução local em 12/11/2026

160 testes relacionados (19 arquivos) e 55 integrações (5 arquivos) passaram,
assim como `npm run lint`, `npm run typecheck`, `npm run build:dev` e
`git diff --check`. Os comandos de testes foram:

```powershell
npm run test -- src/modules/admin/usuarios/usuario-email src/modules/admin/substituicao-admin src/modules/admin/reconciliacao src/modules/admin/notificacoes src/modules/admin/usuarios/components/usuario-email-dialog.test.tsx
npm run test:integration -- tests/integration/admin/usuario-email.test.ts tests/integration/admin/substituicao-admin.test.ts tests/integration/admin/substituicao-admin-concurrency.test.ts tests/integration/admin/reconciliacao.test.ts tests/integration/admin/entregas-notificacao.test.ts
```

Após autorização específica, o roteiro local executou os services/repositories
reais em `dev` e gateways reais do Auth Docker. Destino conferido antes das
mutações: banco `postgres`, schema `dev`, conexão local 55322; papel local
`postgres` com superusuário. Esse papel é o configurado no Docker, não evidencia
isolamento por privilégio entre schemas. Nenhuma conexão de produção foi usada.

| Ensaio | Evidência persistida em dev | Resultado |
| --- | --- | --- |
| E-mail | Operação `f1823764-8448-4f8c-8d23-f9daf9f02e59` | Troca, replay sem alteração da operação, login com novo endereço; original restaurado e login confirmado. |
| Reconciliação | Operação `09f76d1c-82fd-4294-966b-22cb2bd7e705` | Escrita real no Auth seguida de resposta/consulta perdidas por simulação; restauração concluída, uma tentativa no histórico após replay, produtor retorna COMPENSADA e usuário desbloqueado. |
| Candidatura | Operação `d1b78386-765f-4011-be5e-0c78cc23f10b` | Preparação real, replay/retomada sem senha nem nova geração; cancelamento removeu identidade candidata. Admin original continua ativo. |
| Entrega | Evento `70a810d4-efe5-4f02-97fc-357859cfc389`; entrega `70d56e97-69b5-4a9b-845b-3f26ddf4d59b` | Resultado incerto simulado, autorização manual repetida, duas tentativas e um reenvio; exatamente uma mensagem capturada no Mailpit após repetir evento/autorização/processamento. |

O ensaio de envio injetou transporte restrito ao SMTP `localhost:1025` dentro
do container Mailpit, usando seu comando `sendmail`. Não validou o transporte
TLS de produção. A primeira tentativa incerta foi simulada sem transmissão;
a mensagem enviada identifica explicitamente o ensaio sintético, sem recuperação
real de Admin. A caixa do Mailpit foi conferida também pelo Chrome: uma mensagem.

Os ensaios dos serviços não substituem uma sessão HTTP: o executor do roteiro
foi limitado ao Admin sintético e revalidado no banco a cada autorização.
As verificações de sessão/permissão permanecem cobertas pelos testes existentes
e pela conferência autenticada das telas. No Chrome foram conferidos os quatro
fluxos, incluindo preservação de campos/chave após rejeição, prévia/cancelamento,
consulta real de Auth, confirmação obrigatória e histórico de entregas. As
mutações sensíveis foram realizadas pelo roteiro local autorizado, não pela UI.

Registros de operações, auditorias e mensagem sintética foram preservados para
revisão. Não houve promoção de sucessor, migration, commit ou produção.

## Troca de senha do próprio perfil

A migration `0042_trocas_senha_perfil` cria um histórico protegido por RLS, com uma tentativa aberta por usuário. `POST /api/perfil/senha` recebe a chave única da operação e as senhas atual e nova. Só a conta regular autenticada fora de incorporação pode usar a rota. A chave identifica a tentativa e correlaciona auditorias. Nunca registrar senha, token ou conteúdo da solicitação.

A reserva e o início do envio são uma única gravação com auditoria. O sistema trata uma interrupção após essa gravação como envio possivelmente realizado. A confirmação local pode ser repetida sem nova escrita no Auth. A consulta `GET /api/perfil/senha` mostra o último estado do próprio usuário. A conferência `GET /api/administracao/pendencias/trocas-senha` é exclusiva do Admin ativo. Essas consultas classificam envios sem conclusão após dois minutos como incertos.

Em caso de resultado incerto, não repetir a alteração nem tentar restaurar a credencial. Conferir o histórico pelo identificador da operação. Se não houver confirmação, usar a [recuperação administrativa](../../autenticacao/RECUPERACAO_SENHA_TEMPORARIA.md). Somente a conclusão da troca obrigatória encerra uma tentativa pendente como superada, preservando a incerteza original. Uma resposta atrasada não substitui o encerramento.
