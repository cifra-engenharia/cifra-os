# Fluxo de usuário sem perfil

## Estado inicial

Após o autocadastro e a confirmação do e-mail, quando não há atribuição
automática de [Portais básicos](../../autenticacao/BOOTSTRAP_E_SESSAO.md):

- o usuário local é criado na primeira requisição autenticada;
- seu status inicial é `AGUARDANDO_ACESSO`;
- usuário não possui perfil;
- usuário não acessa módulos do ERP.

## Experiência

```text
login
→ resolver usuário
→ verificar perfis ativos
→ nenhum perfil
→ /acesso-pendente
```

## Área permitida

- página de acesso pendente;
- logout;
- recursos técnicos indispensáveis à sessão.

## Liberação

O Admin atribui um ou mais perfis. Contas do autocadastro por e-mail podem
receber perfis sem vínculo com o RH.

O usuário passa a receber a união das permissões.

Com o primeiro perfil ativo, o status passa para `ATIVO`. A próxima requisição
protegida considera o conjunto atualizado de permissões.

Remover o último perfil ativo leva o usuário regular a `AGUARDANDO_ACESSO`,
após confirmação. Inativação e reativação de perfis utilizados também
recalculam esse estado, com confirmação do impacto, sem reativar usuários
`INATIVO`. A regra completa está na
[ADR-017](../../adrs/ADR-017-status-por-perfis.md).
