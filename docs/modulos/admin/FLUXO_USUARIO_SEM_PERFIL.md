# Fluxo de usuário sem perfil

## Estado inicial

Após o autocadastro e a confirmação do e-mail:

- usuário local está ativo;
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

O Admin atribui um ou mais perfis.

O usuário passa a receber a união das permissões.

A estratégia exata de atualização da sessão ainda será definida.
