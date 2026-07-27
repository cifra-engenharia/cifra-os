# Vínculo entre cadastro confirmado e funcionário

## Problema

No momento da validação do CPF, o sistema conhece o funcionário.

Depois, o Supabase Auth envia o e-mail de confirmação.

No primeiro login, o bootstrap precisa recuperar de forma confiável o funcionário
validado anteriormente.

## Opção A — App metadata

Fluxo:

```text
validar CPF
→ criar usuário no Supabase Auth
→ servidor grava funcionario_id em app_metadata
→ usuário confirma e-mail
→ primeiro login
→ bootstrap lê app_metadata
→ valida novamente o funcionário
→ cria usuarios
```

Não utilizar `user_metadata` para essa finalidade.

## Opção B — Cadastro pendente

Fluxo:

```text
validar CPF
→ criar usuário no Supabase Auth
→ criar cadastros_pendentes
→ usuário confirma e-mail
→ primeiro login
→ consumir cadastro pendente
→ criar usuarios
```

## Validações comuns

Independentemente da alternativa:

- `auth_user_id` precisa ser único;
- `funcionario_id` precisa ser único no fluxo;
- funcionário precisa continuar existindo;
- funcionário precisa estar ativo no bootstrap;
- CPF já vinculado não pode gerar segundo usuário;
- falha parcial precisa de compensação;
- operação deve ser idempotente.
