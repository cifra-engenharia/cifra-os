# RH/DP — Modelagem de funcionários

## Estado atual

O módulo está implementado na rota privada `/rh-dp/funcionarios`, com listagem,
busca, filtros, paginação, cadastro, consulta, edição, desligamento, readmissão,
alteração de lotação e histórico. O CRUD não possui exclusão física: vínculos e
movimentações permanecem preservados. A [importação por Excel e CSV](IMPORTACAO_FUNCIONARIOS.md)
inclui prévia, confirmação e relatório. A exportação continua pendente.

Na consulta da lista, uma resposta 403 explica a falta de permissão e oferece
**Voltar ao início**. A resposta 401 indica sessão expirada e oferece
**Entrar novamente**. Falhas temporárias mantêm **Tentar novamente**.

## Ficha do funcionário

**Novo funcionário** reúne Identificação, Endereço, Contato e Vínculo no mesmo
formulário. Os atalhos movem o foco sem apagar o que já foi digitado. A edição
dos dados pessoais compartilha as três primeiras seções. O asterisco indica
campo obrigatório. **Salvar** aponta o primeiro erro identificável e mantém os
dados para correção. **Cancelar** fecha a ficha sem enviar alterações.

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

São obrigatórios `nome`, `cpf`, `cep`, `sexo`, `possui_deficiencia` e
`data_nascimento`. São opcionais `logradouro`, `endereco`, `bairro`, `cidade`,
`telefone` e `celular`.

O CPF é normalizado para 11 dígitos. Uma nova admissão com CPF já cadastrado
reutiliza a pessoa existente, sem duplicar `Funcionario`. A edição usa `versao`
para concorrência otimista.

## Setor opcional

Em RH/DP → Setores, cadastre ou inative setores. A admissão, edição do vínculo e readmissão permitem escolher um setor ativo ou deixar Sem setor. Um setor inativado continua nos vínculos existentes. A readmissão inicia sem setor e não herda a seleção antiga. A migration 0044 preserva os vínculos anteriores com setor nulo. O calendário considera o setor do vínculo ativo.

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

`codigo` e `data_admissao` são obrigatórios. Os demais campos de experiência e
`data_desligamento` são opcionais. O código original é imutável no módulo, o que
impede que um código antigo volte a ficar disponível. Os demais dados usam
controle otimista por `versao`.

O desligamento preenche `data_desligamento`, que não pode ser anterior à
admissão, e encerra a movimentação atual. A readmissão cria outro vínculo, com
novo código, para a mesma pessoa.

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

No cadastro e na readmissão, a movimentação inicial usa origem `MANUAL`. Uma
alteração encerra a movimentação atual e cria a seguinte no mesmo instante.
Cargo e Contrato são opcionais, mas, quando informados, precisam estar ativos.
Não há criação automática nem correspondência por nome.

## Consulta, arquitetura e autorização

A listagem busca por nome, CPF ou código do vínculo, filtra por situação, cargo
e centro de custo atual e pagina dez registros por vez. A tela mostra situação,
vínculo, cargo e centro de custo atuais. O drawer de detalhes apresenta todos os
vínculos e movimentações.

A leitura da view usa TanStack Query e um Route Handler GET privado. A query key
inclui busca, situação, cargo, centro de custo e página, permitindo reutilizar em
memória uma combinação ainda fresca ao navegar entre as views. O endpoint
revalida `rh.funcionarios.visualizar` e as capacidades atuais no servidor e não
autoriza cache HTTP persistente. Depois de uma escrita bem-sucedida, a interface
invalida a família de queries de Funcionários para buscar o estado confirmado.

O cadastro e as demais operações são exibidos em drawer lateral baseado no
shadcn/ui. Os campos de sexo usam `Select`; nascimento, admissão e datas finais
de experiência usam `DatePicker`, com seletores de mês e ano lado a lado e sem
setas de navegação; desligamento permanece com o controle nativo de data do
navegador; cargo e centro de custo usam `Combobox` com busca. Os campos mantêm os
nomes enviados às Server Actions e não alteram a nulabilidade definida no schema
Prisma.

CPF, CEP, telefone e celular possuem máscaras brasileiras durante a digitação e
na edição de valores existentes. A máscara limita a entrada ao tamanho visual de
cada campo; CPF e CEP continuam normalizados pelos schemas Zod antes da escrita.

O fluxo de escrita é:

```text
Server Action → Zod → autorização → service → repository → transação → auditoria
```

Permissões existentes utilizadas:

```text
rh.funcionarios.visualizar   listagem e histórico
rh.funcionarios.criar        pessoa e primeira admissão
rh.funcionarios.editar       pessoa, vínculo e lotação
rh.funcionarios.inativar     desligamento
rh.funcionarios.reativar     readmissão
```

O Admin ativo continua com acesso total pelo helper central. Falhas inesperadas
retornam mensagem sanitizada, sem constraints ou detalhes do banco.

## Consulta de endereço via CEP

Ao informar um CEP válido de oito dígitos nos modos de cadastro ou edição de
dados pessoais, a interface consulta o ViaCEP por um endpoint privado. A rota
revalida a permissão de criar ou editar Funcionários, aceita somente o CEP como
parâmetro e usa o endereço fixo do provedor. Quando houver retorno, apenas
`logradouro`, `bairro` e `cidade` são preenchidos; `endereco` continua manual.
Falhas, CEP inexistente e respostas antigas não removem nem sobrescrevem dados
informados no formulário.

## Auditoria

Criação e edição da pessoa, admissão, readmissão, edição e desligamento do
vínculo e alterações de cargo ou centro de custo são auditadas na mesma
transação. Os detalhes registram apenas metadados, versão e nomes de campos
alterados. CPF, telefone, celular, endereço e valores completos de outros dados
pessoais não são persistidos nos detalhes da auditoria.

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

Nenhuma alteração de schema, migration, seed ou catálogo de permissões foi
realizada durante a implementação do módulo.

## Fora deste ciclo

- exportação;
- criação automática de Cargo ou Contrato;
- correspondência aproximada por nome;
- gestão de usuários, perfis ou permissões.
