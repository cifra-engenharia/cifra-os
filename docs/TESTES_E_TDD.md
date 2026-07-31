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

Coberto:

- credenciais válidas e inválidas pela camada da Server Action;
- validação com `getClaims()` sem `getSession()`;
- Admin ativo sem funcionário ou perfil;
- regular ativo com vínculo consistente;
- acesso pendente;
- usuário inativo, inexistente ou conflitante;
- mensagens públicas sem e-mail, IDs ou erros brutos do Supabase;
- rota privada sem sessão;
- logout limitado à sessão atual;
- layout privado renderizado somente após autorização;
- identificação do usuário sanitizada;
- Dashboard ativo e módulos futuros desabilitados;
- estados vazios sem dados fictícios;
- logout conectado ao layout autenticado;
- estados locais validados com persistência real no schema `test`.

Continuam para marcos futuros:

- troca obrigatória de senha;
- permissões alteradas na próxima requisição;
- navegação funcional dos módulos após suas rotas serem implementadas.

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
