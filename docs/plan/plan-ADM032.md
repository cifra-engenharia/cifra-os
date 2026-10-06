# Plano ADM-032 — Implementar Correlation ID Administrativo

Issue: [DAN-58 — ADM-032](https://linear.app/danilown/issue/DAN-58/adm-032-implementar-correlation-id-administrativo).

Projeto: **CIFRA OS - ADM**.

Estado consultado em 28/09/2026: `Todo`, prioridade urgente e sem dependências bloqueadoras.

Status do plano: **aguardando aprovação humana**. A branch `feat/adm` está pendente de confirmação como base e destino. Antes da implementação, reler a issue no Linear e conferir seus requisitos atuais.

## 1. Resultado esperado

Cada requisição administrativa terá um código de rastreamento único. Quando ocorrer um erro, o usuário poderá informar esse código para localizar os registros da mesma operação nos logs e na auditoria, sem expor dados internos.

## 2. O que será feito e como

- Gerar o identificador no servidor, no início da requisição, para cobrir também falhas de autorização ou validação.
- Reaproveitar `requestId` e a coluna `request_id` existentes como identificador de correlação. Não gerar dois códigos diferentes para a mesma operação.
- Propagar esse código pelos fluxos administrativos existentes: consultas, criação de usuário, alteração de configurações e falhas relacionadas.
- Completar a propagação na emissão de senha temporária feita durante a criação de usuário. Hoje, essa auditoria não recebe o `requestId` da operação.
- Mostrar o código nas mensagens de erro e registrar eventos técnicos mínimos com o mesmo identificador, sem senhas, tokens, dados pessoais ou erros brutos do provedor.
- Documentar o contrato de correlação e como os próximos fluxos deverão utilizá-lo.

O campo de auditoria já existe; **a previsão é não precisar de migration nem de nova dependência**. O modelo enriquecido de auditoria pertence à ADM-016, a política completa de logs à ADM-033 e as pendências futuras às respectivas issues.

## 3. Arquivos prováveis

| Área | Alteração prevista |
|---|---|
| `src/modules/admin/` | Contrato de correlação, propagação nos serviços e mensagens nas interfaces existentes. |
| `src/app/api/administracao/` e `src/app/(private)/administracao/` | Identificação das requisições e tratamento dos erros. |
| `src/modules/auth/senha-temporaria/` | Receber o identificador na emissão vinculada à criação administrativa. |
| `src/core/http/private-api-response.ts` e `src/core/query/query-request.ts` | Avaliar extensão compatível para transportar o código, preservando os demais módulos. |
| `tests/integration/admin/` | Comprovar a persistência do mesmo identificador. |
| `docs/ARQUITETURA.md` e `docs/AUDITORIA.md` | Registrar o padrão de observabilidade e correlação. |

Essa lista é uma previsão; os arquivos finais dependerão da implementação mínima necessária.

## 4. Como conferir

| Critério de aceite | Validação prevista |
|---|---|
| Toda operação administrativa possui identificador | Testar os pontos de entrada existentes, incluindo requisições simultâneas, para comprovar geração e isolamento. |
| Auditoria usa o mesmo identificador | Testes de integração no schema `test` para configurações, criação de usuário e emissão de senha associada. |
| Erros exibem o identificador | Testar erro controlado, falha de autorização e erro inesperado; conferir a exibição na interface. |
| Logs correlacionam eventos | Capturar os registros nos testes e comparar seus identificadores com os da operação e da auditoria. |

Também serão verificados identificadores enviados pelo cliente, ausência de dados sensíveis e preservação das permissões. A issue exige revisão de segurança.

Estão previstos testes focados, lint, typecheck e build. **Nenhuma dessas validações foi executada nesta etapa de planejamento.** O teste manual sugerido será provocar uma falha controlada em usuários/configurações e conferir o código mostrado.

## 5. Modelo e effort sugeridos

**`gpt-6-sol`, effort `high`**. A mudança atravessa requisição, serviços, auditoria e interface, com atenção especial à segurança e à propagação consistente.

## 6. Mensagem de commit sugerida

```text
feat(admin): implementa correlacao administrativa ADM-032
```

## 7. Pendências reais

- Confirmar `feat/adm` como base e destino. É a branch atual e contém as últimas integrações administrativas.
- Aprovar este plano antes da execução.
- Preservar a alteração anterior no `AGENTS.md`, que continua sem commit e não pertence à ADM-032.

O planejamento não alterou código nem o Linear. A skill `plan-linear-issue` determina: “Apresente o plano e aguarde aprovação ou ajustes do usuário.” A implementação permanece aguardando aprovação; o registro deste plano em arquivo não representa aprovação para executar.
