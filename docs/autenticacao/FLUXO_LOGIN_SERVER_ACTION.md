# Fluxo de login por Server Action

## Estado atual

O login e o logout estão implementados por Server Actions. O navegador envia o
formulário ao servidor Next.js e não autentica diretamente pelo Supabase Client.

O formulário declara `method="post"` e os campos de credenciais não possuem
o atributo HTML `name`. Assim, mesmo antes de o JavaScript carregar, o navegador
não inclui o e-mail nem a senha na URL ou no corpo de um envio nativo.
Após o carregamento, a ação de login recebe os valores do estado do formulário.

Entrada do login:

```text
email
senha
```

## Login

1. validar e normalizar a entrada com Zod;
2. chamar `signInWithPassword` no cliente Supabase SSR;
3. validar a identidade retornada com `getClaims()`;
4. localizar `usuarios.auth_user_id` no banco local;
5. conferir tipo, status, e-mail e, para usuário regular, o vínculo confiável em
   `app_metadata.funcionario_id`;
6. redirecionar sem expor detalhes internos.

`getSession()` não é usado como validação de identidade.

## Redirecionamentos

```text
ADMIN + ATIVO
→ /portais

REGULAR + ATIVO + vínculo consistente
→ /portais

REGULAR + AGUARDANDO_ACESSO
→ /acesso-pendente

INATIVO, usuário local inexistente ou vínculo inconsistente
→ encerrar somente a sessão atual e bloquear genericamente
```

O Admin ativo não depende de funcionário nem de perfil. O login não cria usuário
local, não atribui perfil e não executa bootstrap para uma identidade inexistente.
Em Portais, o Admin escolhe o estado e a conta regular segue para sua lotação.
Regular sem lotação segue para `/informar-lotacao` antes de abrir o catálogo.

## Proteção de rotas

O proxy continua responsável somente por atualizar cookies da sessão e chamar
`getClaims()`. Ele não consulta Prisma, perfis ou permissões.

A autorização de entrada ocorre no servidor por um service reutilizável. A rota
`/` já usa essa proteção. Futuras rotas privadas devem usar o mesmo helper ou o
layout do grupo privado.

Rotas públicas:

```text
/login
/cadastro
/cadastro/verifique-seu-email
/auth/confirm
/auth/confirmacao-invalida
```

`/acesso-pendente` é uma rota de estado da sessão, acessível somente para concluir
ou recuperar o bootstrap e apresentar a espera por liberação. Usuário sem sessão
válida é enviado a `/login`.

## Último login operacional — DAN-65

O banco local é a fonte oficial de `usuarios.ultimo_login`, campo opcional
`TIMESTAMPTZ(6)`, sem default nem preenchimento retroativo. O contrato de
29/09/2026 foi complementado em 13/11/2026: falha isolada de gravação mantém
o acesso e a conclusão da troca obrigatória conta quando liberar o ERP.

`executarLogin` registra o horário do servidor somente após `AUTORIZADO`.
Após concluir a troca obrigatória, a action consulta novamente o serviço de
acesso, sem iniciar outra sessão, e registra apenas `AUTORIZADO`. A consulta
reutiliza as regras vigentes; não concede acesso por conta própria. A rota
de destino continua aplicando sua autorização mesmo se essa consulta falhar.

Entrada restrita com senha temporária, candidatura a Admin, acesso pendente,
login rejeitado, navegação e renovação de sessão não registram. A confirmação
da candidatura a Admin não integra esse registro; o próximo login operacional
usa o fluxo normal.

O repository Prisma faz UPDATE condicional atômico por ID obtido do serviço
de autorização: aceita apenas valor nulo ou anterior ao instante capturado.
Gravações concorrentes ou atrasadas não retrocedem a data. Não há nova API
de escrita nem parâmetro de usuário/data controlado pelo navegador.

Falha de persistência mantém a data anterior (inclusive nula) e não bloqueia
login autorizado. O logger existente emite `usuarios.ultimo-login`, nível
WARN, resultado failed e correlação gerada no servidor, sem erro bruto,
identidade ou credencial. Falha do logger também não impede a entrada.
Assim, o dado pode ficar desatualizado durante uma falha; não é um histórico
completo ou evidência de todos os acessos.

## Logout

O logout chama `supabase.auth.signOut({ scope: "local" })`, encerra somente a
sessão corrente e redireciona para `/login`. O botão está conectado à sidebar do
layout autenticado no desktop e no drawer móvel.

## Restrições

- mensagens públicas são genéricas;
- e-mail, IDs e mensagens brutas do Supabase não aparecem nos erros;
- perfis e permissões continuam fora do proxy;
- ocultar navegação não substitui a autorização de rota e de service;
- troca obrigatória e recuperação seguem o contrato de
  [senha temporária](RECUPERACAO_SENHA_TEMPORARIA.md).
