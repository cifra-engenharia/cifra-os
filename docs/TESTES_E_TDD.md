# Testes e TDD

## Bootstrap

Testar:

- criação após confirmação;
- idempotência;
- chamadas simultâneas;
- usuário já existente;
- funcionário inexistente;
- funcionário inativo.

## Transições

Testar:

- primeiro perfil torna usuário ATIVO;
- remoção do último perfil leva a AGUARDANDO_ACESSO;
- perfil inativo não conta;
- usuário INATIVO não é reativado automaticamente;
- Admin não depende de perfil.

## Login

Testar:

- fluxo pela Server Action;
- acesso pendente;
- troca obrigatória;
- usuário inativo;
- permissões alteradas na próxima requisição.

## Sessões

Testar:

- tentativa de revogação ao inativar;
- revogação ao gerar senha temporária;
- backend bloqueia mesmo se a sessão ainda existir.

## Senha temporária

Testar:

- 30 minutos;
- um uso;
- 3 falhas;
- expiração exige nova geração;
- senha anterior não é restaurada;
- nova geração invalida a anterior.

## Banco

Executar integrações no schema `test`.

Testar a constraint de somente um Admin ativo.
