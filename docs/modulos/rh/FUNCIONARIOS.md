# RH/DP — Modelagem de funcionários

## Estado atual

A modelagem de banco foi concluída antes da implementação do módulo. Telas,
CRUD, importação CSV, exportação e resolução de cargo ou contrato por nome ainda
não foram implementados.

## Pessoa

`Funcionario` representa a pessoa e mantém o CPF único. Seus atributos são:

```text
id
nome
cpf
logradouro
endereco
bairro
cidade
telefone
celular
cep
sexo
possui_deficiencia
data_nascimento
versao
created_at
updated_at
```

`sexo` aceita somente `MASCULINO` ou `FEMININO`. `logradouro`, `endereco`,
`bairro`, `cidade`, `telefone` e `celular` são opcionais. Idade não é persistida;
quando necessária, deve ser derivada de `data_nascimento` considerando a data de
referência.

`Funcionario` não possui mais `cargo_id`, `contrato_id` ou `ativo`. Permanecem as
relações com usuário, cadastros pendentes e contratos nos papéis de gestor e
diretor.

## Vínculo empregatício

`VinculoFuncionario` registra cada admissão da pessoa:

```text
id
funcionario_id
codigo
data_admissao
data_desligamento
prazo_experiencia_dias
fim_prazo_experiencia
prorrogacao_dias
fim_prorrogacao
versao
created_at
updated_at
```

- uma pessoa pode possuir vários vínculos históricos;
- `codigo` é único globalmente e nunca pode ser reutilizado;
- vínculo ativo é aquele com `data_desligamento IS NULL`;
- `data_desligamento`, `prazo_experiencia_dias`, `fim_prazo_experiencia`,
  `prorrogacao_dias` e `fim_prorrogacao` são opcionais;
- o índice único parcial `uq_vinculo_funcionario_ativo` impede dois vínculos
  ativos para a mesma pessoa;
- as datas finais de experiência e prorrogação são persistidas como recebidas,
  sem recálculo pelo sistema.

## Histórico de cargo e centro de custo

`MovimentacaoFuncionario` registra a lotação de cada vínculo:

```text
vinculo_id
cargo_id opcional
contrato_id opcional
inicio_em
fim_em
origem
created_at
```

A chave primária é composta por `vinculo_id` e `inicio_em`. `origem` aceita
`IMPORTACAO` ou `MANUAL`.

- movimentação atual é aquela com `fim_em IS NULL`;
- o índice único parcial `uq_movimentacao_funcionario_atual` permite somente uma
  movimentação atual por vínculo;
- a primeira importação usa o instante da importação em `inicio_em`;
- mudanças futuras encerram a movimentação atual e criam outro registro;
- Cargo e Contrato possuem relações inversas com as movimentações;
- `contrato_id`, que representa o centro de custo, é opcional;
- as FKs de `cargo_id` e `contrato_id` usam `ON DELETE RESTRICT`.

## Autocadastro

A elegibilidade depende da existência de vínculo empregatício ativo, e não de um
status na pessoa. Uma pessoa sem vínculo ou apenas com vínculos encerrados recebe
a mesma resposta pública genérica já usada pelo fluxo.

O relacionamento `Usuario → Funcionario`, as regras excepcionais do Admin e o
uso de `app_metadata.funcionario_id` não foram alterados.

## Migration

`0004_remodelagem_funcionarios` cria as novas tabelas, enums, constraints,
índices e FKs. Antes de remover as colunas antigas, a migration aborta se
encontrar qualquer registro em `funcionarios`; não existe conversão automática ou
preenchimento inventado.

`0005_campos_opcionais_funcionarios` remove o `NOT NULL` dos campos pessoais e
de experiência confirmados como opcionais. As migrations `0004` e `0005` foram
aplicadas somente no schema `test`. O schema `public` permanece na `0003` até
aplicação operacional posterior e revisão do banco alvo.
