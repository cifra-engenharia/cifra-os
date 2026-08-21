# Regras de negócio — Licitações

## Clientes

- nome obrigatório;
- unicidade normalizada entre ativos e inativos;
- registro inativo deve ser reativado;
- exclusão lógica;
- somente ativos em novas associações;
- concorrência por versão.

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

Durante a vigência, usar faixas globais.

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
