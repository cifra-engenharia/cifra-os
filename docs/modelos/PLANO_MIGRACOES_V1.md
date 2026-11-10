# Plano de migrations V1 — Proposta

> Registro histórico preservado. Modelos, propostas e estados de aplicação abaixo
> correspondem à época deste documento, não ao estado atual dos ambientes.
> Consulte o [status atual](../STATUS_DO_PROJETO.md), o schema e as migrations
> executáveis em `prisma/`. Para execução, use [Ambientes](../AMBIENTES.md).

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

Essa coluna histórica foi removida pela `0004`; a lotação passou a pertencer às
movimentações do vínculo empregatício.

### SQL complementar

- código único entre contratos ativos;
- código lowercase e sem espaços;
- datas em ordem;
- nível de alerta;
- faixas sem sobreposição;
- ordem única entre faixas ativas;
- checks de versão.

## Migration 0003 — Cadastro público

### Enums

- `StatusCadastroPendente`;
- `CodigoFalhaCadastroPendente`;
- `ResultadoTentativaCadastroPublico`.

### Tabelas

- `cadastros_pendentes`;
- `tentativas_cadastro_publico`.

### SQL complementar

- uma pendência `PENDENTE` por funcionário;
- um e-mail em pendência `PENDENTE`;
- e-mail lowercase e limitado a `@cifraengenharia.com.br`;
- validade e janela de reenvios consistentes;
- HMACs de IP e CPF em hexadecimal lowercase;
- `request_id` UUID e único;
- RLS habilitada sem policies públicas.

Aplicação:

```text
schema test: aplicada e validada
schema public: aplicada com sucesso
```

As tabelas `cadastros_pendentes` e `tentativas_cadastro_publico` foram iniciadas
sem registros. A migration não cria conta Auth, usuário local nem Admin.

## Migration 0004 — Remodelagem de funcionários

### Enums

- `SexoFuncionario`;
- `OrigemMovimentacaoFuncionario`.

### Tabelas e alterações

- `Funcionario` passa a representar a pessoa;
- criação de `vinculos_funcionarios`;
- criação de `movimentacoes_funcionarios`;
- remoção de `funcionarios.cargo_id`, `funcionarios.contrato_id` e
  `funcionarios.ativo`;
- índice único parcial para um vínculo ativo por pessoa;
- índice único parcial para uma movimentação atual por vínculo;
- FKs restritivas de movimentação para Cargo e Contrato;
- RLS habilitada nas novas tabelas, sem policies amplas.

A migration aborta antes da remoção das colunas antigas se `funcionarios`
contiver qualquer registro. Nenhuma conversão automática foi aprovada.

Aplicação:

```text
schema test: aplicada e validada
schema public: não aplicada
```

## Migration 0005 — Campos opcionais de funcionários

- torna opcionais logradouro, endereço, bairro, cidade, telefone e celular;
- torna opcionais prazo e fim de experiência, prorrogação e fim da prorrogação;
- preserva `data_desligamento` e o centro de custo (`contrato_id`) como
  opcionais.

Aplicação:

```text
schema test: aplicada e validada
schema public: não aplicada
```

## Alertas administrativos

A migration de alertas administrativos permanece sem numeração reservada e deve
aguardar a modelagem final:

- destinatários de alerta;
- alertas administrativos;
- resoluções de alerta.

## RLS

As policies devem ser adicionadas por funcionalidade.

Como nenhuma leitura direta do navegador está aprovada, não criar policy ampla.

## Shadow database

Por usar banco remoto, o Prisma Migrate precisa de uma estratégia de shadow
database compatível com o ambiente.

Essa configuração será fechada no scaffold.
