# Modelo de dados — Licitações

## Contrato

Principais colunas:

```text
id UUID
codigo
estado_id
contrato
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
