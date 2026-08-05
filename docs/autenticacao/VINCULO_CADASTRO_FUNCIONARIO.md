# Vínculo entre cadastro, pendência e funcionário

## Problema

No momento da validação do CPF, o sistema conhece o funcionário.

Depois, o Supabase Auth envia o e-mail de confirmação.

No primeiro login, o bootstrap precisa recuperar de forma confiável o funcionário
validado anteriormente.

## Decisão aprovada

O fluxo utiliza os dois mecanismos, com responsabilidades diferentes:

```text
validar CPF
→ criar ou renovar cadastros_pendentes
→ criar usuário no Supabase Auth
→ comprovar a conta nova com user_metadata.signup_nonce
→ servidor preserva os metadados existentes
→ servidor grava funcionario_id em app_metadata
→ servidor remove signup_nonce
→ /auth/confirm executa verifyOtp
→ confirmar cadastros_pendentes de forma idempotente
→ primeira requisição autenticada
→ bootstrap usa getClaims e lê app_metadata
→ confere a pendência operacional
→ valida novamente a existência de vínculo empregatício ativo
→ cria usuarios com AGUARDANDO_ACESSO
```

`app_metadata.funcionario_id` é o vínculo confiável usado pelo backend.
`user_metadata.signup_nonce` é temporário, não autoriza nenhuma ação e deve ser
removido depois da validação. A pendência local registra o estado operacional até a
confirmação; ela não é um usuário local e não concede acesso.

## Validações

- `auth_user_id` precisa ser único;
- pode existir somente uma pendência ativa por funcionário;
- pode existir somente uma pendência ativa por e-mail;
- funcionário precisa continuar existindo;
- funcionário precisa possuir vínculo empregatício ativo no bootstrap;
- funcionário com qualquer usuário local vinculado não pode gerar outro cadastro;
- falha parcial precisa de compensação;
- operação deve ser idempotente;
- confirmação já concluída não cria nova auditoria;
- falha temporária após `verifyOtp` preserva a sessão para recuperação;
- conta preexistente ou ambígua nunca pode ser alterada ou excluída;
- somente conta comprovadamente nova pode ser removida em compensação;
- nenhum usuário local é criado antes da confirmação e do primeiro acesso
  autenticado.

As regras completas do fluxo estão em `CADASTRO_E_LOGIN.md`.
