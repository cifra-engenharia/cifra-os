# Modelo relacional V1 — Proposta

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
- importacoes_funcionarios;
- itens_importacao_funcionarios.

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
