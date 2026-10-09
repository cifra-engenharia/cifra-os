# Regras de negócio — Licitações

## Clientes

- nome obrigatório;
- CNPJ numérico ou alfanumérico obrigatório na criação, com formato e dígitos verificadores válidos;
- na edição, CNPJ pode ser incluído, substituído ou apagado; omissão do campo preserva o documento;
- CNPJ normalizado sem pontuação e em maiúsculas, único entre clientes ativos e inativos;
- unicidade normalizada entre ativos e inativos;
- registro inativo deve ser reativado;
- exclusão lógica;
- somente ativos em novas associações;
- concorrência por versão.

A consulta CNPJá é informativa. Ausência de resultado, indisponibilidade ou
situação cadastral diferente de ATIVA não impedem salvar nome e CNPJ localmente
válidos. A situação na Receita não controla a ativação do Cliente nem comprova
regularidade fiscal. Persistem somente o documento e o nome escolhido.

## Contratos

### Obrigatórios

```text
codigo
estado_id
contrato
nome_fantasia
gestor_id
diretor_id
cliente_id
dt_inicio_cont
dt_enc_exec
dt_enc_vig_cont
situacao
valor_contratual
```

### Opcionais persistidos

```text
renovavel
reajuste_disp
adt_recomendado
saldo_estimado
perc_executado
tp_garantia
valor_garantia
vig_garantia
nv_alerta
obs
```

### Derivados

```text
prazo_exec_dias
prazo_vig_cont
dias_restantes_vigencia
status_vigencia
semaforo
gestor_inativo
diretor_inativo
```

`prazo_exec_dias` representa a quantidade de dias corridos incluindo tanto a
data de início quanto a data de encerramento da execução.

### Código

- lowercase;
- sem espaços;
- único entre ativos;
- imutável em contrato ativo;
- alterável durante reativação de inativo;
- justificativa opcional;
- auditoria obrigatória.

### Datas

```text
dt_inicio_cont <= dt_enc_exec <= dt_enc_vig_cont
```

### Responsáveis inativos

Consulta é permitida.

Qualquer edição exige substituição antes de salvar.

### Elegibilidade de responsáveis

- Gestor deve possuir vínculo ativo e cargo atual na categoria `GERENCIA`.
- Diretor deve possuir vínculo ativo e cargo atual na categoria `DIRETORIA`.
- Na edição, responsáveis históricos permanecem identificáveis, mas devem ser
  substituídos antes de salvar quando não forem mais elegíveis.

### Situação

```text
ATIVO
SUSPENSO
ENCERRADO
RESCINDIDO
```

### Vigência

```text
data_atual < início → NAO_INICIADO
data_atual > fim → VENCIDO
```

A data atual corresponde ao dia civil de `America/Sao_Paulo`. As datas são
comparadas como datas de calendário, sem depender do fuso horário do servidor.

`dias_restantes_vigencia` é a diferença, em dias civis, entre a data final da
vigência e a data atual:

```text
no dia do encerramento → 0
depois do encerramento → valor negativo
```

`NAO_INICIADO` e `VENCIDO` são estados automáticos e não recebem semáforo. O
resultado derivado utiliza `semaforo = null` nesses casos. Ambos possuem
apresentação neutra; `VENCIDO` deve ser apresentado em cinza e não reutiliza o
vermelho das faixas que exigem atenção antes do vencimento.

Durante a vigência, usar as faixas globais ativas. Os limites são inclusivos:

```text
dias_min <= dias_restantes_vigencia <= dias_max
```

Quando `dias_max` for nulo, a faixa não possui limite superior.

Uma configuração global válida deve cobrir continuamente todos os dias inteiros
a partir de zero:

- a primeira faixa começa em `0`;
- não existem lacunas ou sobreposições;
- cada faixa seguinte começa no dia posterior ao limite máximo anterior;
- a última faixa não possui limite máximo.

Erros de configuração devem identificar o intervalo problemático e orientar a
correção. Não utilizar apenas mensagem genérica de configuração inválida.

Não existe seed obrigatório de faixas iniciais. As faixas são configuradas por
Licitações.

Antes da criação do primeiro Contrato deve existir uma configuração global de
vigência válida. Sem essa configuração, a criação deve ser rejeitada pelo
backend.

Na interface:

- usuário com `licitacoes.configuracoes_vigencia.editar` deve ser direcionado
  para configurar as faixas;
- usuário sem essa permissão deve receber bloqueio informativo.

### Campos financeiros protegidos

```text
valorContratual
saldoEstimado
percExecutado
valorGarantia
```

- valores reais somente podem ser retornados com
  `licitacoes.contratos.visualizar_valores`;
- criar Contrato exige `licitacoes.contratos.criar` e
  `licitacoes.contratos.editar_valor`;
- alterar qualquer campo financeiro protegido exige
  `licitacoes.contratos.editar` e `licitacoes.contratos.editar_valor`;
- a proteção e a remoção de valores não autorizados devem ocorrer no backend.

### Nível de alerta

Inteiro opcional de 1 a 5.

### Nome fantasia

- obrigatório;
- representa o nome operacional e amigável do contrato;
- não possui restrição de unicidade;
- é utilizado como rótulo padrão quando outros módulos exibem ou selecionam um contrato;
- o campo `contrato` permanece como identificação formal do contrato;
- interfaces operacionais devem priorizar `nome_fantasia` para exibição.
