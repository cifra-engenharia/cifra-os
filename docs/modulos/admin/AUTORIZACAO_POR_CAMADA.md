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

## Apresentação de acesso negado — DAN-62

Nas páginas que usam `requireAdminPagePermission`, a recusa `ACCESS_DENIED`
continua registrada como WARN e interrompe a renderização protegida. O servidor
redireciona para `/administracao/acesso-negado`, página estática no layout privado,
com explicação em português e link para o dashboard geral. O destino é fixo.
Não há mudança nas permissões exigidas, serviços ou respostas das APIs.

Erros de autenticação, indisponibilidade e erros desconhecidos continuam sendo
propagados. Recuperação/substituição do Admin usam guards diretamente; essas
rotas e recusas tardias após o primeiro guard não estão abrangidas pelo ajuste.

## Redefinição administrativa de senha — ADM-013 / DAN-40

O detalhe exige `admin.usuarios.visualizar` e retorna
`capabilities.redefinirSenha` calculada no servidor. Admin ou detentor de
`admin.usuarios.redefinir_senha` pode emitir para outro regular elegível.
Permissão de consulta e de emissão permanecem independentes. A interface oculta
a ação para a própria conta, Admin, inativos e bloqueio técnico de e-mail.

O serviço exige a permissão específica e confere novamente o executor no banco
na transação. Depois dos locks, revalida tipo, status e bloqueio do alvo. A
emissão e a auditoria reutilizam a infraestrutura de senha temporária na mesma
transação; o repository não recebe credenciais para alterar o Supabase Auth.
O [contrato de recuperação](../../autenticacao/RECUPERACAO_SENHA_TEMPORARIA.md#redefinição-administrativa--dan-40)
define confirmação, motivo, apresentação única e efeitos nas sessões.

## Gerenciamento dos perfis do usuário — ADM-009

A ação **Gerenciar perfis** na listagem de usuários permite selecionar múltiplos
perfis e conferir as inclusões, remoções, permissões ganhas/perdidas e o status
resultante antes de confirmar. A navegação e a listagem preservam suas permissões
existentes. As operações específicas exigem `admin.usuarios.gerenciar_perfis`
na fronteira do service, sem conceder consulta administrativa ampla implicitamente:

- `GET /api/administracao/usuarios/[id]/perfis`: associações e catálogo;
- `POST /api/administracao/usuarios/[id]/perfis/impacto`: prévia sem escrita;
- `PATCH /api/administracao/usuarios/[id]/perfis`: gravação confirmada.

IDs repetidos são deduplicados; perfis inexistentes e campos desconhecidos são
rejeitados. Perfis inativos podem permanecer associados, mas não concedem acesso.
Atribuição a usuário `INATIVO` é proibida; remover associações mantém seu bloqueio.
O primeiro perfil ativo torna o regular `ATIVO`; remover o último, após confirmação
explícita do impacto, leva a `AGUARDANDO_ACESSO`, conforme a ADR-017. O Admin mantém
seu tipo e status, com acesso independente de perfis.

A gravação exige versão do usuário, confirmação e resumo SHA-256 da prévia. O
servidor recalcula o impacto sob o mesmo lock transacional utilizado pelas escritas
de perfis e pela criação manual. Mudanças nos vínculos, usuário ou perfis envolvidos
invalidam a confirmação anterior. O resumo detecta obsolescência e não substitui
autorização. Cancelar não grava; seleção sem diferenças não incrementa versão nem
gera auditoria.

Associações, status, versão e eventos `ATRIBUICAO_PERFIL`, `REMOCAO_PERFIL` e, quando
necessário, `ALTERACAO_STATUS` são persistidos na mesma transação. Os eventos de
associação guardam somente os IDs adicionados/removidos. Executor e correlação
vêm do servidor; falha na auditoria desfaz toda a alteração. As respostas são
privadas e sem cache. A interface atualiza listagem/detalhes após salvar e o backend
aplica as permissões atuais na próxima requisição protegida. Não há migration,
alteração no Supabase Auth ou mudança no tipo do usuário.

## Alteração de status do usuário — ADM-008

`GET /api/administracao/usuarios/[id]/status` consulta a confirmação e
`PATCH` no mesmo endpoint grava a alteração. Ambos exigem
`admin.usuarios.alterar_status` na fronteira do service. A permissão não
concede consulta administrativa ampla. Somente contas `REGULAR` são aceitas.

`ATIVO` ou `AGUARDANDO_ACESSO` podem passar para `INATIVO`. A inativação aceita
motivo opcional de até 500 caracteres e `revogarSessoes`, desmarcado por padrão.
`INATIVO` pode ser reativado explicitamente: o servidor calcula `ATIVO` com
ao menos um perfil ativo associado ou `AGUARDANDO_ACESSO` sem perfil ativo.
Não se escolhe um status arbitrário nem se altera o tipo ou os perfis da conta.

A gravação exige ação, versão, confirmação e resumo SHA-256 da consulta. O
servidor confere novamente usuário e presença de perfil ativo sob o lock
compartilhado com as escritas de perfis. Versão ou impacto desatualizados e
transições incompatíveis são recusados; a interface exige recarregar antes
de confirmar novamente. Cancelar não grava.

Status, incremento de versão, encerramento opcional das sessões locais e
auditoria `ALTERACAO_STATUS` pertencem à mesma transação. A auditoria registra
estado anterior/novo, executor, correlação e versão; na inativação também
guarda o motivo validado (ou nulo) e a escolha `sessoesEncerradas`.
Falha na auditoria ou no encerramento desfaz a operação inteira. Executor e
correlação vêm do servidor. As respostas são privadas e sem cache.

Usuário inativo continua bloqueado pelo backend independentemente da opção
de sessões e não recebe novos perfis. Alterações de perfis não substituem sua
reativação explícita. A listagem e os detalhes são invalidados após salvar.
Não há migration ou chamada para revogação global no Supabase.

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
