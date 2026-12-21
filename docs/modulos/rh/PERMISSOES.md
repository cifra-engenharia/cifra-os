# Permissões de RH

## Consulta RH

```text
rh.funcionarios.visualizar
rh.cargos.visualizar
```

## Operador RH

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
```

## Gestor RH

Recebe todas as permissões de RH e:

```text
auditoria.visualizar_rh
```

Todos os perfis de RH autorizados visualizam CPF completo.

## Setores

A consulta exige `rh.setores.visualizar`. Criar exige também `rh.setores.criar` e editar ou inativar exige também `rh.setores.editar`. A seleção de setor no formulário usa as permissões do vínculo.
