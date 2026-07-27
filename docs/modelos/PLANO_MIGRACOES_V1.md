# Plano de migrations V1 — Proposta

## Princípios

- Prisma Migrate é a única fonte;
- SQL especial entra na migration correspondente;
- não usar `db push` como implantação;
- cada migration deve aplicar também no schema `test`;
- migrations destrutivas exigem comunicação prévia.

## Migration 0001 — Core, Admin e RH mínimo

### Enums

- CategoriaCargo;
- TipoUsuario;
- StatusUsuario;
- TipoRedefinicaoSenha;
- StatusRedefinicaoSenha;
- status das importações.

### Tabelas

- estados;
- cargos;
- funcionarios;
- usuarios;
- perfis;
- permissoes;
- usuarios_perfis;
- perfis_permissoes;
- redefinicoes_senha;
- auditorias;
- importacoes_funcionarios;
- itens_importacao_funcionarios.

### SQL complementar

- CPF somente 11 dígitos;
- usuário regular exige funcionário;
- somente um Admin ativo;
- uma redefinição ativa por usuário;
- checks de versão;
- RLS habilitada conforme estratégia aprovada.

## Migration 0002 — Licitações

### Tabelas

- clientes;
- contratos;
- faixas_vigencia.

### Alteração de RH

Adicionar:

```text
funcionarios.contrato_id
```

após a criação de `contratos`.

### SQL complementar

- código único entre contratos ativos;
- código lowercase e sem espaços;
- datas em ordem;
- nível de alerta;
- faixas sem sobreposição;
- ordem única entre faixas ativas;
- checks de versão.

## Migration 0003 — Alertas administrativos

Aguardar a modelagem final.

Proposta de entidades:

- destinatarios_alerta;
- alertas_administrativos;
- resolucoes_alerta.

## RLS

As policies devem ser adicionadas por funcionalidade.

Como nenhuma leitura direta do navegador está aprovada, não criar policy ampla.

## Shadow database

Por usar banco remoto, o Prisma Migrate precisa de uma estratégia de shadow
database compatível com o ambiente.

Essa configuração será fechada no scaffold.
