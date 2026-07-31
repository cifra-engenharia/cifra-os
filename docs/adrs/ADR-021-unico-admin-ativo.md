# Único Admin ativo

## Status

Aceito.

## Decisão

Podem existir Admins históricos inativos, mas apenas uma conta Admin pode estar ATIVA.

O bootstrap inicial usou verificação prévia, advisory transaction lock, nova
verificação dentro da transação e o índice parcial `uq_usuarios_admin_ativo` como
proteção final contra concorrência. Esse mecanismo CLI foi encerrado após a
criação do primeiro Admin.
