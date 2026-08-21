# API e fluxos — Licitações

## Clientes

A consulta paginada de Clientes exige
`licitacoes.clientes.visualizar` e permite busca por nome e filtro por registros
ativos, inativos ou todos.

Criação, edição, inativação e reativação exigem, respectivamente:

```text
licitacoes.clientes.criar
licitacoes.clientes.editar
licitacoes.clientes.inativar
licitacoes.clientes.reativar
```

Criação e edição ocorrem em modal. As escritas validam o nome, preservam a
unicidade normalizada, usam `versao` para concorrência e registram auditoria na
mesma transação.

Quando já existir um Cliente inativo com o mesmo nome normalizado, uma nova
criação deve ser rejeitada e o cadastro existente deve ser reativado.

## Criação de Contrato

A criação exige conjuntamente:

```text
licitacoes.contratos.criar
licitacoes.contratos.editar_valor
```

Antes de persistir o primeiro Contrato, o backend deve confirmar a existência de
uma configuração global de vigência válida. A criação deve ser rejeitada quando
essa configuração não existir.

Na interface, a ausência da configuração deve:

- direcionar usuários com `licitacoes.configuracoes_vigencia.editar` para o
  fluxo de configuração;
- apresentar bloqueio informativo aos demais usuários.

## Atualização

- código não é aceito na edição comum;
- versão obrigatória;
- responsável inativo deve ser substituído.

Alterar qualquer campo financeiro protegido exige conjuntamente:

```text
licitacoes.contratos.editar
licitacoes.contratos.editar_valor
```

Campos financeiros protegidos:

```text
valorContratual
saldoEstimado
percExecutado
valorGarantia
```

Valores reais desses campos somente podem ser retornados com
`licitacoes.contratos.visualizar_valores`. A redaction deve ocorrer no backend.

## Reativação

```json
{
  "versao": 3,
  "codigo_novo": "ctr-017-b",
  "justificativa": "opcional"
}
```

A permissão de reativação também autoriza alterar o código nesse fluxo.

## Configuração global de vigência

Não existe seed obrigatório de faixas iniciais.

`licitacoes.configuracoes_vigencia.editar` autoriza:

```text
criar faixa
editar faixa
inativar faixa
reordenar faixa
```

As operações permanecem sujeitas às validações de intervalo, ordem,
concorrência e auditoria transacional.

## Auditoria e valores financeiros

`auditoria.visualizar_licitacoes` não concede acesso financeiro.

Valores financeiros em eventos de auditoria somente podem ser retornados quando
o usuário também possuir `licitacoes.contratos.visualizar_valores`. A redaction
deve ocorrer no backend.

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
