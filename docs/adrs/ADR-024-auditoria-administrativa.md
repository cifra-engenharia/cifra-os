# Auditoria administrativa transacional e sanitizada

## Status

Aceito — implementação do contrato da ADM-016 / DAN-42 em 01/10/2026.

## Contexto

`Auditoria` já registra executor, entidade, ação, data, snapshots e `requestId`.
A ADM-032 entrega a correlação compartilhada. A ADM-016 exige resumo, proteção
de credenciais e rollback local, preservando os eventos antigos e sem antecipar
funcionalidades administrativas futuras.

## Decisão

- Evoluir a tabela existente com resumo opcional e índice de correlação,
  por migration aditiva, sem reconstruir históricos.
- Centralizar a projeção e validação dos eventos administrativos em
  `writeAdminAudit`, chamado pelo repository com a transação da mutação.
- Usar catálogo controlado para entidade, ação e resumo. Before/after passam
  por schemas de campos permitidos; dados desconhecidos são descartados.
- Secrets usam `[PROTEGIDO]` integralmente nos dois snapshots. Senhas,
  tokens e material criptográfico não pertencem às projeções de auditoria.
- Reutilizar `requestId` para o `correlationId` da operação, sem segundo ID.
- Propagar falha de auditoria para rollback. Não incluir chamadas ao Auth
  na transação local nem alterar as compensações dos respectivos fluxos.

## Consequências

Eventos antigos continuam com resumo nulo. Novos consumidores precisam
integrar o contrato e revisar campos permitidos dentro das próprias issues.
Não são introduzidos acesso de consulta, retenção, gestão de secrets,
notificações ou pendências. Auditoria e logs técnicos permanecem separados;
logs contêm somente contexto operacional sanitizado e correlação.

Detalhes e limites estão em [Auditoria](../AUDITORIA.md).
