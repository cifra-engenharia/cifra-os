# Admin excepcional

## Status

Aceito.

## Decisão

Admin é tipo de usuário com acesso total e não perfil comum.

O primeiro Admin foi criado em 31/07/2026 por bootstrap CLI servidor, fora do seed
e sem endpoint HTTP. Ele possui e-mail corporativo confirmado, senha definitiva,
`funcionario_id = null` e nenhuma associação de perfil. O mecanismo CLI foi
encerrado; novos Admins serão criados exclusivamente por dentro do sistema.

A substituição usa uma conta administrativa separada e exige confirmação do
primeiro acesso do sucessor antes da troca. O fluxo aprovado, ainda a implementar,
está na [ADR-021](ADR-021-unico-admin-ativo.md#substituição--aprovada-em-29092026-dan-41).
