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
- rate limit;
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

A página pública exige proteção contra automação. A tecnologia exata continua pendente.
