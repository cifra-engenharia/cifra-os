# Catálogo inicial de permissões

## Licitações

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

## RH/DP

```text
rh.funcionarios.visualizar
rh.funcionarios.criar
rh.funcionarios.editar
rh.funcionarios.inativar
rh.funcionarios.reativar
rh.funcionarios.importar
rh.funcionarios.exportar

rh.cargos.visualizar
rh.cargos.criar
rh.cargos.editar
rh.cargos.inativar
rh.cargos.reativar

auditoria.visualizar_rh
```

## Administrador

```text
admin.dashboard.visualizar

admin.usuarios.visualizar
admin.usuarios.incorporar
admin.usuarios.criar
admin.usuarios.editar
admin.usuarios.alterar_status
admin.usuarios.gerenciar_perfis
admin.usuarios.redefinir_senha
admin.usuarios.redefinir_senha_admin

admin.perfis.visualizar
admin.perfis.gerenciar
admin.perfis.alterar_status
admin.perfis.gerenciar_permissoes

admin.auditoria.gerenciar

admin.pendencias.visualizar
admin.pendencias.resolver

admin.configuracoes.visualizar
admin.configuracoes.editar
admin.configuracoes.seguranca

admin.secrets.gerenciar
admin.notificacoes.reenviar
```

O catálogo é controlado exclusivamente por `prisma/seed-core.ts` e persistido
com `upsert` por código. A execução pode ser repetida sem criar permissões ou
vínculos duplicados.

`admin.usuarios.redefinir_senha_admin` pode ser concedida ao perfil complementar `Recuperação do Admin`.

Ela não implica outras permissões administrativas.

`admin.notificacoes.reenviar` permite consultar metadados operacionais e autorizar
uma tentativa manual de e-mail (DAN-56). Exige também `admin.dashboard.visualizar`.
Não concede acesso aos avisos pessoais de outros usuários e não é atribuída
automaticamente aos perfis regulares pelo seed.

## Endereços do GTI

A consulta geral dos endereços ativos é nacional e requer acesso autenticado. A gestão exige leitura e, para gravar, a permissão específica da ação. Os perfis têm identificadores permanentes e atribuição manual, independentes de Portais.

| Permissão | Perfis iniciais |
| --- | --- |
| `enderecos.administracao.visualizar` | Consulta de Endereços, Editor de Endereços, Gestor de Endereços |
| `enderecos.administracao.gerenciar` | Editor de Endereços, Gestor de Endereços |
| `enderecos.administracao.alterar_status` | Gestor de Endereços |

Excluir um endereço exige as três permissões acima em conjunto. Ver [gestão e vínculos com Licitações](../gti/ENDERECOS.md).

## Portais do GTI

Os códigos `admin.perfis.*` e `admin.usuarios.gerenciar_perfis` protegem
as operações de perfis no GTI. Consulte a
[decisão de fronteira entre módulos](../../adrs/ADR-028-gestao-de-perfis-no-gti.md).

| Permissão | Perfis que recebem a permissão na primeira carga |
| --- | --- |
| `portais.administracao.visualizar` | Consulta de Portais, Editor de Portais, Gestor de Portais |
| `portais.administracao.gerenciar` | Editor de Portais, Gestor de Portais |
| `portais.administracao.alterar_status` | Gestor de Portais |
| `portais.acessos.gerenciar` | Gestor de Portais |

A carga identifica esses três perfis por UUID permanente. Execuções posteriores preservam nome, situação e permissões. Se um perfil de outra origem já ocupar o nome inicial, a carga do catálogo informa a colisão e desfaz a transação. A mesma proteção impede que um perfil de Portais renomeado receba permissões por ocupar o nome inicial de um perfil legado. A atribuição de perfis a usuários continua manual.

## Calendário e setores

Calendário é um tópico próprio. O grupo Eventos possui cinco permissões independentes.

- `rh.setores.visualizar` — Visualizar setores
- `rh.setores.criar` — Criar setores
- `rh.setores.editar` — Editar setores
- `calendario.eventos.criar` — Criar eventos
- `calendario.eventos.editar_proprios` — Editar eventos próprios
- `calendario.eventos.editar_terceiros` — Editar eventos de terceiros
- `calendario.eventos.cancelar_proprios` — Cancelar eventos próprios
- `calendario.eventos.cancelar_terceiros` — Cancelar eventos de terceiros
