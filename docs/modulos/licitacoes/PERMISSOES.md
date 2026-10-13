# Permissões de Licitações

## Consulta Licitações

```text
licitacoes.clientes.visualizar
licitacoes.contratos.visualizar
licitacoes.contratos.visualizar_valores
```

## Operador Licitações

```text
licitacoes.clientes.visualizar
licitacoes.clientes.criar
licitacoes.clientes.editar
licitacoes.contratos.visualizar
licitacoes.contratos.criar
licitacoes.contratos.editar
licitacoes.contratos.visualizar_valores
licitacoes.contratos.editar_valor
```

## Gestor Licitações

Recebe todas as permissões de Licitações, incluindo:

```text
licitacoes.clientes.visualizar
licitacoes.clientes.criar
licitacoes.clientes.editar
licitacoes.clientes.inativar
licitacoes.clientes.reativar
licitacoes.contratos.visualizar
licitacoes.contratos.criar
licitacoes.contratos.editar
licitacoes.contratos.visualizar_valores
licitacoes.contratos.editar_valor
licitacoes.contratos.inativar
licitacoes.contratos.reativar
auditoria.visualizar_licitacoes
```

## Matriz financeira de Contratos

Campos protegidos:

```text
valorContratual
saldoEstimado
percExecutado
garantias[].valorGarantia
```

Operações:

```text
criar Contrato = licitacoes.contratos.criar
               + licitacoes.contratos.editar_valor

alterar campo financeiro = licitacoes.contratos.editar
                          + licitacoes.contratos.editar_valor

receber valor real = licitacoes.contratos.visualizar_valores
```

## Auditoria de Licitações

Recebe somente:

```text
auditoria.visualizar_licitacoes
```

Essa permissão não concede acesso a valores financeiros. Valores financeiros em
eventos de auditoria exigem também
`licitacoes.contratos.visualizar_valores` e devem sofrer redaction no backend
quando essa permissão adicional não estiver presente.

Garantias usam a matriz financeira do contrato. Apenas `editar` permite mudar
tipo/vigência e incluir itens sem valor. Remover qualquer garantia salva exige
`editar_valor`, mesmo sem valor preenchido ou quando o ID é omitido no payload.
O service verifica essa condição após ler os registros sob lock, antes de
gravar. Valores omitidos são preservados; valores presentes em itens salvos
(inclusive limpeza) e valores preenchidos em novos itens exigem autorização
financeira. Detalhe, edição e auditoria restringem cada `valorGarantia` sem
`visualizar_valores`; a permissão de edição não concede leitura financeira.
