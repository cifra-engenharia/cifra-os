# Matriz inicial de perfis e permissões

## Regra de escopo

Perfis de um módulo não enxergam dados de outro módulo.

Admin é a exceção com acesso total.

## Licitações

| Permissão | Consulta Licitações | Operador Licitações | Gestor Licitações | Admin |
|---|:---:|:---:|:---:|:---:|
| Visualizar clientes | ✓ | ✓ | ✓ | ✓ |
| Criar clientes | — | ✓ | ✓ | ✓ |
| Editar clientes | — | ✓ | ✓ | ✓ |
| Inativar clientes | — | — | ✓ | ✓ |
| Reativar clientes | — | — | ✓ | ✓ |
| Visualizar contratos | ✓ | ✓ | ✓ | ✓ |
| Criar contratos | — | ✓ | ✓ | ✓ |
| Editar contratos | — | ✓ | ✓ | ✓ |
| Visualizar valores | ✓ | ✓ | ✓ | ✓ |
| Editar valor contratual | — | ✓ | ✓ | ✓ |
| Inativar contratos | — | — | ✓ | ✓ |
| Reativar contratos | — | — | ✓ | ✓ |
| Visualizar vigência | ✓ | — | ✓ | ✓ |
| Editar vigência | — | — | ✓ | ✓ |
| Auditoria de Licitações | — | — | ✓ | ✓ |

## RH/DP

| Permissão | Consulta RH | Operador RH | Gestor RH | Admin |
|---|:---:|:---:|:---:|:---:|
| Visualizar funcionários | ✓ | ✓ | ✓ | ✓ |
| Visualizar CPF completo | ✓ | ✓ | ✓ | ✓ |
| Criar funcionários | — | ✓ | ✓ | ✓ |
| Editar funcionários | — | ✓ | ✓ | ✓ |
| Inativar funcionários | — | ✓ | ✓ | ✓ |
| Reativar funcionários | — | ✓ | ✓ | ✓ |
| Importar funcionários | — | ✓ | ✓ | ✓ |
| Exportar funcionários | — | ✓ | ✓ | ✓ |
| Visualizar cargos | ✓ | ✓ | ✓ | ✓ |
| Criar cargos | — | ✓ | ✓ | ✓ |
| Editar cargos | — | ✓ | ✓ | ✓ |
| Inativar cargos | — | — | ✓ | ✓ |
| Reativar cargos | — | — | ✓ | ✓ |
| Auditoria de RH | — | — | ✓ | ✓ |

## Perfis complementares

| Perfil | Permissão | Acesso operacional |
|---|---|---|
| Auditoria de Licitações | `auditoria.visualizar_licitacoes` | Não |
| Auditoria de RH | `auditoria.visualizar_rh` | Não |
| Auditoria Administrativa | `auditoria.visualizar_admin` | Não |
| Recuperação do Admin | `admin.usuarios.redefinir_senha_admin` | Não |

## Recuperação do Admin

O perfil `Recuperação do Admin`:

- pode ser atribuído a usuários regulares;
- permite redefinir somente a conta Admin;
- não concede acesso ao módulo Administrador;
- não permite redefinir outros usuários;
- não permite alterar e-mail, perfil ou dados da conta Admin.

## Admin

Admin é representado por:

```text
tipo_usuario = ADMIN
```

Admin pode redefinir a senha de usuários comuns.
