# API e fluxos — Licitações

## Atualização

- código não é aceito na edição comum;
- versão obrigatória;
- responsável inativo deve ser substituído.

## Reativação

```json
{
  "versao": 3,
  "codigo_novo": "ctr-017-b",
  "justificativa": "opcional"
}
```

A permissão de reativação também autoriza alterar o código nesse fluxo.

## Cálculos retornados

```text
prazo_exec_dias
prazo_vig_cont
dias_restantes_vigencia
status_vigencia
semaforo
gestor_inativo
diretor_inativo
```
