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

### Preenchimento parcial

Todos os campos de preenchimento são opcionais. Ausências e strings vazias
(inclusive espaços) são normalizadas para `null`, sem zeros ou dados fictícios.
`situacao` mantém o padrão `ATIVO`; IDs técnicos, ativação, versão e timestamps
continuam obrigatórios. Formatos, limites e elegibilidade são validados quando
há valor. O campo `renovavel` foi removido; auditorias históricas são preservadas.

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

Cada prazo é calculado somente com suas duas datas presentes; caso contrário,
retorna `null`. Execução usa `dt_inicio_cont` e `dt_enc_exec`; vigência usa
`dt_inicio_vig_cont` e `dt_enc_vig_cont`. Ambos incluem os dois extremos.

`prazo_exec_dias` representa a quantidade de dias corridos incluindo tanto a
data de início quanto a data de encerramento da execução.

### Código

- lowercase;
- sem espaços;
- único entre ativos;
- opcional, podendo ser preenchido, alterado ou apagado na edição e reativação;
- múltiplos contratos sem código são permitidos;
- códigos preenchidos usam lock transacional e índice único parcial entre ativos;
- justificativa opcional;
- auditoria obrigatória.

### Datas

```text
dt_inicio_cont <= dt_enc_exec <= dt_enc_vig_cont
dt_inicio_vig_cont <= dt_enc_vig_cont
```

Cada comparação se aplica apenas quando ambas as datas estão preenchidas.
Não existe restrição entre os dois inícios.

### Responsáveis inativos

Consulta é permitida.

Na edição, a associação deve ser substituída por responsável elegível ou limpa.

### Elegibilidade de responsáveis

- Gestor deve possuir vínculo ativo e cargo atual na categoria `GERENCIA`.
- Diretor deve possuir vínculo ativo e cargo atual na categoria `DIRETORIA`.
- Na edição, responsáveis históricos permanecem identificáveis, mas devem ser
  substituídos ou removidos antes de salvar quando não forem mais elegíveis.

### Situação

```text
ATIVO
SUSPENSO
ENCERRADO
RESCINDIDO
```

### Vigência

```text
data_atual < dt_inicio_vig_cont → NAO_INICIADO
data_atual > fim → VENCIDO
```

Sem início ou fim da vigência, a classificação é `null`: apresentar
“Vigência não informada”, sem semáforo. Esses contratos permanecem em consultas
e exportações sem filtros derivados; não correspondem a status ou semáforo.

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

Durante a vigência, a classificação é fixa e calculada no backend:

| Dias restantes | Status | Semáforo |
| --- | --- | --- |
| 0 a 60 | A_VENCER | VERMELHO |
| 61 a 90 | A_VENCER | AMARELO |
| Acima de 90 | REGULAR | VERDE |

Os limites representam dias corridos, não meses de calendário. Não existe
configuração prévia, personalização, nível de alerta ou bloqueio de cadastro
por ausência de faixas. A regra vale também para contratos já existentes.

### Campos financeiros protegidos

```text
valorContratual
saldoEstimado
percExecutado
garantias[].valorGarantia
```

- valores reais somente podem ser retornados com
  `licitacoes.contratos.visualizar_valores`;
- criar Contrato exige `licitacoes.contratos.criar` e
  `licitacoes.contratos.editar_valor`;
- alterar qualquer campo financeiro protegido exige
  `licitacoes.contratos.editar` e `licitacoes.contratos.editar_valor`;
- a proteção e a remoção de valores não autorizados devem ocorrer no backend.

### Nome fantasia

- opcional;
- representa o nome operacional e amigável do contrato;
- não possui restrição de unicidade;
- é utilizado como rótulo padrão quando outros módulos exibem ou selecionam um contrato;
- o campo `contrato` é apresentado como “Objeto”;
- interfaces priorizam nome fantasia, depois código e, sem ambos,
  “Contrato sem identificação — <ID>”, inclusive no RH e filtros de auditoria.

### Garantias

Contrato aceita zero, uma ou várias garantias, em ordem de cadastro e com ID
estável. Tipo, valor e vigência são opcionais; preenchimento parcial e valor
zero são válidos. Novos itens inteiramente vazios são ignorados. Limpar campos
de um item salvo mantém a garantia; exclusão é explícita ao salvar.

Na edição, coleção omitida preserva garantias; lista vazia remove todas. IDs
duplicados, inválidos ou de outro contrato são rejeitados. Valores omitidos
são preservados. Apenas `editar` permite alterar tipo/vigência e adicionar
garantias sem valor. Informar/alterar valor ou remover qualquer garantia salva
exige `editar_valor`, inclusive remoção por omissão do ID. Contrato, garantias,
versão e auditoria são gravados na mesma transação, sob o lock do contrato.
