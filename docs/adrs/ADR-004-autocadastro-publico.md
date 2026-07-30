# Autocadastro público

## Status

Aceito.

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

As regras completas estão em:

```text
docs/autenticacao/CADASTRO_E_LOGIN.md
```
