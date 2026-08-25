# Modelo de dados — Licitações

## Contrato

Principais colunas:

```text
id UUID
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
renovavel
reajuste_disp
adt_recomendado
valor_contratual
saldo_estimado
perc_executado
tp_garantia
valor_garantia
vig_garantia
nv_alerta
obs
ativo
versao
created_at
updated_at
```

`nome_fantasia` é obrigatório, não único e serve como rótulo operacional padrão. `contrato` preserva a identificação formal/oficial.

## Faixa de vigência

```text
id
ordem
dias_min
dias_max
status_vigencia
semaforo
ativo
versao
created_at
updated_at
```

O `semaforo` persistido em uma faixa continua obrigatório e utiliza os valores
do enum existente. No resultado derivado de um Contrato, porém, o semáforo é
opcional: `NAO_INICIADO` e `VENCIDO` retornam `semaforo = null` e recebem
apresentação neutra na interface.

As faixas ativas formam uma cobertura contínua de `0` até uma última faixa sem
limite máximo. Essa completude é uma regra do conjunto e não exige novos campos
ou persistência da classificação no Contrato.
