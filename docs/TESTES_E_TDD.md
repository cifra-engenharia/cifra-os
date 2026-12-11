# Testes e TDD

## Bootstrap

Testar:

- criação após confirmação;
- idempotência;
- chamadas simultâneas;
- usuário já existente;
- funcionário inexistente;
- funcionário sem vínculo empregatício ativo.

## Modelagem de funcionários

Coberto no schema `test`:

- CPF único por pessoa;
- vínculos históricos, desligamento e readmissão;
- código de vínculo único;
- um único vínculo ativo por pessoa;
- uma única movimentação atual por vínculo;
- histórico de movimentações;
- FKs restritivas de Cargo e Contrato;
- ausência de coluna de idade;
- nulabilidade dos dados pessoais, de experiência e centro de custo opcionais;
- autocadastro permitido somente com vínculo empregatício ativo.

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
- Portais como página inicial e navegação dos módulos conforme permissões;
- estados vazios sem dados fictícios;
- logout conectado ao layout autenticado;
- estados locais validados com persistência real no schema `test`.

## Autorização

Coberto:

- Admin ativo com acesso total e sem dependência de perfil;
- Admin inativo bloqueado;
- união e deduplicação de permissões de múltiplos perfis ativos;
- perfil inativo sem concessão de acesso;
- usuário sem perfil e permissão ausente;
- `AGUARDANDO_ACESSO` e `INATIVO` bloqueados;
- verificações de uma, qualquer ou todas as permissões;
- alteração de perfil refletida na requisição seguinte;
- erros sem IDs ou detalhes internos;
- persistência real no schema `test`, sem chamada ao Supabase.

A troca obrigatória de senha possui implementação e testes em
`src/modules/auth/senha-temporaria/`. Administração, RH/DP e Licitações
também possuem rotas implementadas. Cobertura existente não substitui a execução
dos testes pertinentes a cada alteração.

## Sessões

Testar:

- tentativa de revogação ao inativar;
- revogação ao gerar senha temporária;
- backend bloqueia mesmo se a sessão ainda existir.

## Senha temporária

Testar:

- validade configurável, com padrão de 30 minutos;
- um uso;
- limite configurável, com padrão de 3 falhas;
- expiração exige nova geração;
- senha anterior não é restaurada;
- nova geração invalida a anterior.

## Banco

Executar integrações no schema `test`.

Testar a constraint de somente um Admin ativo.
