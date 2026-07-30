# Riscos e controles

## Associação CPF e e-mail

O sistema valida:

- CPF de funcionário ativo;
- e-mail com domínio corporativo.

Não existe, inicialmente, um e-mail cadastrado no funcionário para comprovar que o endereço pertence ao titular do CPF.

Risco residual:

```text
uma pessoa com e-mail corporativo válido pode tentar usar o CPF de outro funcionário ativo
```

Controles:

- nome mascarado;
- resposta genérica;
- rate limit transacional;
- confirmação de e-mail;
- auditoria;
- usuário sem acesso até Admin atribuir perfil.

## Enumeração

Não informar explicitamente:

- CPF inexistente;
- CPF inativo;
- CPF já vinculado;
- conta existente.

## Página pública

A consulta de CPF aplica:

- cinco consultas permitidas por IP em 15 minutos;
- três consultas permitidas por CPF em 24 horas;
- `request_id` UUID obrigatório e idempotente;
- locks consultivos transacionais em ordem determinística.

Tentativas bloqueadas são persistidas, mas não contam para prolongar as janelas.
Esse rate limit não se aplica ao envio final nem ao reenvio.

IP e CPF são protegidos com HMAC-SHA-256, saída hexadecimal lowercase e separação
de domínio `ip:` e `cpf:`. O segredo vem de
`AUTH_RATE_LIMIT_HMAC_SECRET`, em Base64, com no mínimo 32 bytes.

Nenhum IP ou CPF bruto é persistido na tabela de tentativas. IP ausente ou
inválido falha de forma fechada. Inicialmente, os registros ficam retidos sem
exclusão automática.

## Confirmação e bootstrap

- token inválido, vencido ou já usado recebe mensagem genérica;
- redirecionamentos usam somente a origem canônica de `APP_URL`;
- token e parâmetros fornecidos pelo visitante não são propagados;
- identidade autenticada vem de `getClaims`;
- vínculo inconsistente encerra somente a sessão corrente;
- falha temporária do banco preserva a sessão e permite recuperação idempotente;
- usuário local `INATIVO` nunca é reativado automaticamente;
- nenhum perfil é atribuído durante o bootstrap;
- testes do Supabase Auth usam mocks e não acessam o provedor real.
