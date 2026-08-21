# Permissões de Licitações

## Consulta Licitações

```text
licitacoes.clientes.visualizar
licitacoes.contratos.visualizar
licitacoes.contratos.visualizar_valores
licitacoes.configuracoes_vigencia.visualizar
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
licitacoes.configuracoes_vigencia.visualizar
licitacoes.configuracoes_vigencia.editar
auditoria.visualizar_licitacoes
```

## Configuração global de vigência

`licitacoes.configuracoes_vigencia.editar` autoriza criar, editar, inativar e
reordenar faixas de vigência.

## Matriz financeira de Contratos

Campos protegidos:

```text
valorContratual
saldoEstimado
percExecutado
valorGarantia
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
