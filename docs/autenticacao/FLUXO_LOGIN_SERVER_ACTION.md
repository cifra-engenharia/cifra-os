# Fluxo de login por Server Action

## Estado atual

O login e o logout estão implementados por Server Actions. O navegador envia o
formulário ao servidor Next.js e não autentica diretamente pelo Supabase Client.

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
→ /

REGULAR + ATIVO + vínculo consistente
→ /

REGULAR + AGUARDANDO_ACESSO
→ /acesso-pendente

INATIVO, usuário local inexistente ou vínculo inconsistente
→ encerrar somente a sessão atual e bloquear genericamente
```

O Admin ativo não depende de funcionário nem de perfil. O login não cria usuário
local, não atribui perfil e não executa bootstrap para uma identidade inexistente.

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

## Logout

O logout chama `supabase.auth.signOut({ scope: "local" })`, encerra somente a
sessão corrente e redireciona para `/login`. O botão está conectado à sidebar do
layout autenticado no desktop e no drawer móvel.

## Restrições

- mensagens públicas são genéricas;
- e-mail, IDs e mensagens brutas do Supabase não aparecem nos erros;
- perfis e permissões continuam fora do proxy;
- ocultar navegação não substitui a autorização de rota e de service;
- troca obrigatória de senha e recuperação de senha permanecem fora deste marco.
