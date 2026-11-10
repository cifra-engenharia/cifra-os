# Plano de seeds V1

> Registro histórico preservado. Modelos, propostas e estados de aplicação abaixo
> correspondem à época deste documento, não ao estado atual dos ambientes.
> Consulte o [status atual](../STATUS_DO_PROJETO.md), o schema e as migrations
> executáveis em `prisma/`. Para execução, use [Ambientes](../AMBIENTES.md).

## 1. Estados brasileiros

Seed idempotente com:

- 26 estados;
- Distrito Federal;
- UF;
- nome;
- código IBGE.

## 2. Catálogo de permissões

Usar o catálogo aprovado.

Cada permissão deve ser criada ou atualizada pelo código.

## 3. Perfis

Criar:

```text
Consulta Licitações
Operador Licitações
Gestor Licitações
Consulta RH
Operador RH
Gestor RH
Auditoria de Licitações
Auditoria de RH
Auditoria Administrativa
Recuperação do Admin
```

## 4. Perfil-permissão

Sincronizar os relacionamentos aprovados.

O seed não deve remover permissões extras criadas depois sem uma regra explícita.

## 5. Conta Admin

Não armazenar no repositório:

- e-mail real;
- senha;
- senha temporária;
- secret key.

A primeira conta Admin foi criada por procedimento seguro separado em 31/07/2026.
O mecanismo temporário foi encerrado e o seed continua proibido de criar ou
alterar contas administrativas.

## 6. Não seedar inicialmente

- funcionários reais;
- cargos com nomes de negócio ainda não definidos;
- clientes;
- contratos;
- faixas de vigência;
- destinatários reais;
- dados de teste no schema `public`.

## 7. Dados de teste

Factories e fixtures devem operar somente no schema `test`.
