# Autorização por camada

## Estado da implementação

A fundação server-side está implementada em:

```text
src/modules/auth/authorization/
```

O fluxo reutiliza `ResolveSessionAccessService`, que valida `getClaims()`, o
usuário local, seu status, tipo e vínculo. Depois disso, o repository de
autorização consulta `usuarios_perfis`, `perfis`, `perfis_permissoes` e
`permissoes` para resolver o acesso atual.

Os códigos administrativos oficiais são definidos em `prisma/seed-core.ts` e
validados pelos helpers com o código exato solicitado. O catálogo não pode ser
criado ou alterado pela interface.

Não existe cache persistente. Alterações em perfis, vínculos ou permissões são
observadas na próxima requisição. O proxy não participa dessa resolução.

## Regras efetivas

- Admin `ATIVO` possui acesso total sem funcionário, perfil ou permissão;
- Admin não `ATIVO` é bloqueado pela validação de sessão;
- usuário `REGULAR` precisa estar `ATIVO`;
- permissões são a união das permissões de todos os perfis ativos associados;
- códigos repetidos em mais de um perfil aparecem uma única vez;
- perfil inativo deixa de conceder todas as suas permissões imediatamente;
- não existem permissões negativas;
- `AGUARDANDO_ACESSO` e `INATIVO` não acessam operações protegidas;
- ausência de permissão, lista vazia ou falha na resolução negam o acesso.

## Helpers servidores

Os helpers de `authorization.server.ts` são exclusivos do servidor:

| Helper | Contrato |
|---|---|
| `requireAuthenticatedUser()` | exige identidade e usuário local autorizados e retorna somente identificação sanitizada, ID local e tipo |
| `requireAdmin()` | exige Admin ativo; regular recebe erro controlado |
| `hasPermission(codigo)` | retorna booleano e falha de forma fechada |
| `requirePermission(codigo)` | retorna o usuário autorizado ou lança erro controlado |
| `requirePermissionContext(codigo)` | exige a permissão e retorna, em uma única resolução, o usuário e o conjunto efetivo para decisões adicionais da mesma página |
| `hasAnyPermission(codigos)` | autoriza quando ao menos um código é efetivo |
| `hasAllPermissions(codigos)` | autoriza somente quando todos os códigos são efetivos |
| `requireAnyPermission(codigos)` | versão obrigatória da verificação de qualquer permissão |
| `requireAllPermissions(codigos)` | versão obrigatória da verificação de todas as permissões |

Os erros públicos são limitados a autenticação necessária, acesso não autorizado
ou indisponibilidade da validação. Eles não incluem IDs, perfis, permissões
resolvidas nem mensagens brutas do banco.

## 1. Navegação

O menu é montado com base nas permissões.

Exemplos:

- contratos exigem `licitacoes.contratos.visualizar`;
- funcionários exigem `rh.funcionarios.visualizar`;
- Administração exige usuário Admin.

## 2. Rotas

A tentativa de abrir URL diretamente deve ser bloqueada.

Rotas protegidas por capacidade devem chamar o helper adequado no servidor. A
proteção visual do menu não substitui esse controle.

## 3. Server Actions e Route Handlers

Validar:

- sessão;
- usuário ativo;
- tipo Admin ou permissão necessária;
- entrada;
- regra de negócio.

## 4. Services

A autorização também deve existir na fronteira de negócio.

Não confiar apenas no guard da rota.

## 5. Repository

Repository não decide permissão. Recebe uma operação já autorizada.

O repository da fundação de autorização é uma exceção estritamente de leitura:
ele resolve os códigos efetivos a pedido do service, filtrando perfis ativos. A
decisão final continua no service.

## 6. RLS

RLS é defesa adicional.

Nenhuma leitura direta está aprovada inicialmente.

## 7. Perfil inativo

Perfil inativo não concede permissões, mesmo se o vínculo em `usuarios_perfis` permanecer.

## 8. Usuário inativo

Usuário inativo perde acesso.

A validação de sessão bloqueia o usuário e tenta encerrar a sessão atual. A
autorização não depende apenas do logout para negar novas requisições.

## 9. Recuperação da conta Admin

A ação de redefinir a conta Admin aceita:

```text
usuário local ATIVO
+
perfil ativo
+
permissão admin.usuarios.redefinir_senha_admin
```

A permissão não libera navegação administrativa.

O gerenciamento de permissões de perfil da ADM-011 exige exclusivamente
`admin.perfis.gerenciar_permissoes` na consulta, prévia e gravação do service.
Possuir `admin.usuarios.redefinir_senha_admin` não concede essa capacidade,
listagem de perfis ou entrada no módulo. Associar a permissão de recuperação
não acrescenta permissões operacionais implicitamente.

As alterações confirmadas de permissões são observadas na próxima requisição
protegida. A prévia distingue perda efetiva e acesso mantido por outro perfil
ativo; perfis inativos não contribuem para essa união. Admin ativo continua
independente das associações. Veja o [fluxo de perfis](PERFIS.md).

A rota ou ação específica deve ser acessível sem expor o restante do módulo.

Admin continua autorizado a redefinir usuários comuns pelo seu acesso excepcional.
