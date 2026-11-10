# Modelo relacional V1 — Proposta

> Registro histórico preservado. Modelos, propostas e estados de aplicação abaixo
> correspondem à época deste documento, não ao estado atual dos ambientes.
> Consulte o [status atual](../STATUS_DO_PROJETO.md), o schema e as migrations
> executáveis em `prisma/`. Para execução, use [Ambientes](../AMBIENTES.md).

## Entidades

### Core

- estados;
- auditorias.

### Licitações

- clientes;
- contratos;
- faixas_vigencia.

### RH

- cargos;
- funcionarios;
- vinculos_funcionarios;
- movimentacoes_funcionarios;
- importacoes_funcionarios;
- itens_importacao_funcionarios.

`funcionarios` representa a pessoa com CPF único. Vínculo empregatício e
lotação/histórico pertencem, respectivamente, a `vinculos_funcionarios` e
`movimentacoes_funcionarios`. A modelagem detalhada e vigente está em
`docs/modulos/rh/FUNCIONARIOS.md`.

### Administrador

- usuarios;
- perfis;
- permissoes;
- usuarios_perfis;
- perfis_permissoes;
- redefinicoes_senha.

## Usuário

Estados:

```text
AGUARDANDO_ACESSO
ATIVO
INATIVO
```

O usuário local é criado no bootstrap da primeira requisição autenticada.

## Admin

Pode existir mais de um registro histórico do tipo Admin.

A constraint permite somente:

```text
um registro com tipo_usuario = ADMIN e status = ATIVO
```

## Redefinição

A geração temporária revoga as sessões existentes.

O mecanismo de credencial permanece sob responsabilidade do Supabase Auth.
A tabela local registra somente metadados da operação.
