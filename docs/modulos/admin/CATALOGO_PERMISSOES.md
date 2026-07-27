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

licitacoes.configuracoes_vigencia.visualizar
licitacoes.configuracoes_vigencia.editar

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
admin.usuarios.visualizar
admin.usuarios.ativar
admin.usuarios.inativar
admin.usuarios.atribuir_perfis

admin.perfis.visualizar
admin.perfis.criar
admin.perfis.editar
admin.perfis.inativar
admin.perfis.reativar
admin.perfis.atribuir_permissoes

admin.permissoes.visualizar

admin.alertas.visualizar
admin.alertas.configurar

admin.usuarios.redefinir_senha_admin

auditoria.visualizar_admin
```

`admin.usuarios.redefinir_senha_admin` pode ser concedida ao perfil complementar `Recuperação do Admin`.

Ela não implica outras permissões administrativas.
