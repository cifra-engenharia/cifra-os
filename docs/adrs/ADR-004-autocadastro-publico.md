# Autocadastro público

## Status

Substituído pela [ADR-024](ADR-024-autocadastro-por-email.md).

## Decisão

Cadastro público em duas etapas, com consulta protegida de CPF, nome mascarado,
e-mail `@cifraengenharia.com.br`, senha e confirmação obrigatória de e-mail.

O fluxo mantém uma pendência operacional local por 24 horas, aplica rate limit com
HMAC de IP e CPF e usa `app_metadata.funcionario_id` como vínculo confiável no
Supabase Auth. Nenhum perfil ou usuário local é criado antes da confirmação.

A confirmação usa `/auth/confirm`, `verifyOtp` e uma sessão SSR mantida em cookies.
O usuário local nasce de forma idempotente na requisição autenticada seguinte.
Inconsistências encerram somente a sessão corrente; falhas temporárias do banco
preservam a sessão para recuperação.

A interface usa TanStack Form e Server Actions. Entre a consulta do CPF e o envio
final, o navegador mantém somente um token opaco autenticado e criptografado com
AES-256-GCM, válido por 15 minutos. O segredo
`AUTH_REGISTRATION_STEP_SECRET` é exclusivo do servidor, em Base64, com no mínimo
32 bytes. O envio final sempre revalida o funcionário no banco.

As regras completas estão em:

```text
docs/autenticacao/CADASTRO_E_LOGIN.md
```
