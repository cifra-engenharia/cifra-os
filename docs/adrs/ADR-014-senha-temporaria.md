# Recuperação por senha temporária

## Status

Aceito, complementado pela [política de segurança](ADR-022-politica-seguranca.md).
Validade de 30 minutos e limite de 3 falhas são padrões configuráveis; o contrato
de consumo está em [Configurações](../modulos/admin/CONFIGURACOES.md).

## Decisão

A senha temporária:

- é exibida uma única vez;
- não é enviada por e-mail;
- vale por 30 minutos;
- permite um uso bem-sucedido;
- é invalidada após 3 falhas;
- obriga troca antes de acessar o ERP.
