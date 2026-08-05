# Registro histórico do bootstrap do primeiro Admin

## Objetivo

O primeiro acesso administrativo do CIFRA OS foi criado com sucesso em
31/07/2026 por um comando CLI exclusivamente servidor. Nenhuma credencial, e-mail
ou Auth ID dessa conta é registrada na documentação.

O fluxo não pertencia ao seed e não possuía página, Server Action, Route Handler
ou endpoint HTTP. Depois da criação do primeiro Admin, o mecanismo foi encerrado:

- o script npm foi removido;
- o entrypoint local `scripts/bootstrap-admin.ts` foi apagado;
- os módulos exclusivos do bootstrap foram removidos;
- o comando não deve ser recriado ou reutilizado.

Novos Admins e todas as demais operações administrativas deverão ocorrer
exclusivamente por dentro do sistema, com autenticação e autorização próprias.

## Controles utilizados na execução inicial

O comando exigia terminal TTY e solicitava:

1. e-mail do Admin;
2. senha oculta;
3. confirmação da senha;
4. confirmação literal `CRIAR ADMIN`.

Regras:

- e-mail normalizado em lowercase;
- somente `@cifraengenharia.com.br`;
- senha definitiva com pelo menos 8 caracteres;
- senha e confirmação devem coincidir;
- senha não é aceita por argumento nem variável de ambiente;
- senha não é impressa, registrada ou retornada;
- qualquer confirmação diferente de `CRIAR ADMIN` cancela sem alteração.

## Segurança aplicada na execução inicial

- `.env.local` é carregado somente durante a execução;
- o Prisma deve confirmar `current_schema() = public` antes da chamada Auth;
- somente o cliente administrativo do Supabase é usado;
- nenhuma URL, chave ou credencial é exibida;
- importar os módulos não executa o bootstrap;
- a conta Auth é criada com `email_confirm: true`, sem sessão ou e-mail de
  confirmação.

## Registro local criado

Após a criação comprovadamente nova no Supabase Auth, o registro local utiliza:

```text
auth_user_id = ID retornado pelo Supabase Auth
email = e-mail corporativo normalizado
tipo_usuario = ADMIN
status = ATIVO
funcionario_id = null
troca_senha_obrigatoria = false
```

O Admin:

- não é funcionário;
- não recebe perfil;
- não recebe senha temporária;
- não possui troca obrigatória automática;
- é autorizado pela tabela local `usuarios`, não por metadata de papel no Auth.

O seed continua sem criar Admin e não deve assumir essa responsabilidade.

## Concorrência e auditoria aplicadas

O fluxo verifica inicialmente se já existe Admin ativo e se o e-mail local está
ocupado. Depois da criação Auth, uma transação PostgreSQL:

1. adquire advisory transaction lock fixo do bootstrap;
2. verifica novamente Admin ativo, e-mail e `auth_user_id`;
3. cria o usuário local;
4. registra a auditoria na mesma transação.

O índice parcial `uq_usuarios_admin_ativo` permanece como proteção final.

A auditoria usa:

```text
modulo = ADMIN
entidade = USUARIO
acao = CRIACAO
usuario_id = null
origem = BOOTSTRAP_CLI
request_id = UUID gerado pelo comando
```

Senha, e-mail completo, `auth_user_id`, chave Supabase, token e respostas do SDK
não entram nos detalhes da auditoria.

## Compensação prevista na execução

Se a conta Auth for criada, mas a transação local falhar, somente a conta criada
naquela execução é excluída. Conta preexistente ou ambígua nunca é adotada,
alterada ou removida.

Se a exclusão compensatória falhar, o comando encerra com mensagem crítica
sanitizada e orienta revisão manual no painel do Supabase antes de nova tentativa.

## Próximos marcos

Login, logout e proteção inicial das rotas privadas foram implementados após o
bootstrap. O dashboard e o layout autenticado também estão implementados.

1. implementar o módulo RH/DP;
2. importar ou cadastrar pessoas e seus vínculos empregatícios com CPF;
3. validar o autocadastro público contra o Supabase Auth real;
4. ativar gradualmente os módulos e suas métricas reais.
