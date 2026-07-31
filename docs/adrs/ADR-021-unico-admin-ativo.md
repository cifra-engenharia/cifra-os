# Único Admin ativo

## Status

Aceito.

## Decisão

Podem existir Admins históricos inativos, mas apenas uma conta Admin pode estar ATIVA.

O bootstrap usa verificação inicial, advisory transaction lock, nova verificação
dentro da transação e o índice parcial `uq_usuarios_admin_ativo` como proteção
final contra concorrência.
