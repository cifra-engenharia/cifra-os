# AGENTS.md — CIFRA OS

## 1. Regra principal

Não transforme hipótese em requisito aprovado.

Antes de alterar código:

1. leia a documentação oficial;
2. identifique a regra solicitada;
3. confira decisões pendentes;
4. valide o impacto nos módulos;
5. escreva ou ajuste testes;
6. implemente somente o que está confirmado.

## 2. Arquitetura

- Next.js full stack com App Router;
- monólito modular;
- repositório único;
- sem DDD;
- sem microserviços;
- sem CQRS;
- sem camadas artificiais.

## 3. Stack obrigatória

- Node.js 22.14.0;
- npm;
- Next.js;
- TypeScript;
- Supabase PostgreSQL e Auth;
- Prisma e Prisma Migrate;
- RLS;
- Tailwind e shadcn/ui;
- TanStack Form;
- Zod;
- TanStack Query;
- Zustand;
- TanStack Table;
- Vitest;
- React Testing Library;
- ESLint;
- Prettier.

### Tema visual

- modo claro é o padrão do site;
- preferência de tema do sistema operacional não altera o tema automaticamente;
- modo escuro é ativado somente por ação explícita no botão da sidebar do sistema;
- a variante escura usa a classe `.dark`, sem `prefers-color-scheme`.

## 4. Módulos

### Licitações

- clientes;
- contratos;
- configuração de vigência;
- auditoria de Licitações.

### RH/DP

- cargos;
- funcionários;
- importação e exportação de funcionários;
- auditoria de RH.

### Administrador

- usuários;
- perfis;
- permissões;
- destinatários de alertas;
- auditoria administrativa.

### Core

- autenticação;
- autorização;
- auditoria;
- banco;
- erros;
- estados;
- utilitários compartilhados.

## 5. Fronteiras

- RH controla funcionários, não usuários.
- Administrador controla usuários, perfis e permissões.
- Licitações controla clientes, contratos e vigência.
- Um módulo não replica entidade pertencente a outro.

## 6. Escritas

Toda escrita segue:

```text
entrada
→ schema Zod
→ autenticação
→ autorização
→ service
→ repository Prisma
→ transação
→ auditoria
```

Regra de negócio não fica em componente, página, Server Action ou `route.ts`.

## 7. Leituras

- leitura pelo servidor é o padrão inicial;
- leitura direta pelo Supabase Client somente após aprovação específica;
- nenhuma tabela está liberada diretamente por padrão;
- RLS não substitui autorização do backend.

## 8. Perfis e permissões

- um usuário pode possuir vários perfis;
- permissões são aditivas;
- somente perfis ativos concedem permissões;
- não existem permissões negativas na primeira versão;
- usuário comum sem perfil entra somente na área de acesso pendente;
- Admin é um tipo excepcional de usuário e possui acesso total;
- Admin não depende de perfil comum para autorizar ações;
- somente Admin gerencia usuários, perfis e permissões.

## 9. Visibilidade dos módulos

- somente perfis operacionais de Licitações acessam clientes, contratos e configuração de vigência;
- perfil de Auditoria de Licitações acessa apenas a auditoria;
- perfis de RH não acessam dados de Licitações;
- perfis de Licitações não acessam RH sem receber também um perfil de RH;
- Admin é a exceção com acesso total;
- ocultar menu não é segurança;
- rota e service devem validar autorização.

## 10. Contratos

### Código

- obrigatório;
- sem espaços;
- lowercase no banco;
- uppercase na interface;
- único entre ativos;
- contrato ativo não permite alteração;
- contrato inativo pode alterar o código somente durante a reativação;
- justificativa é opcional;
- auditoria registra código anterior e novo.

### Datas

```text
dt_inicio_cont <= dt_enc_exec <= dt_enc_vig_cont
```

### Prazos derivados

```text
prazo_exec_dias
prazo_vig_cont
```

Não são persistidos.

Contagem:

```text
01/01/2026 até 02/01/2026 = 1 dia
```

### Responsáveis inativos

- contrato continua consultável;
- ícone de atenção e tooltip;
- qualquer salvamento exige substituir gestor ou diretor inativo.

### Vigência

Estados fixos:

```text
NAO_INICIADO
REGULAR
A_VENCER
VENCIDO
```

Semáforos fixos:

```text
VERDE
AMARELO
LARANJA
VERMELHO
```

Faixas são globais e configuradas por Licitações.

### Nível de alerta

- opcional;
- manual;
- inteiro de 1 a 5;
- significado de cada nível ainda pendente.

## 11. Funcionário, vínculo empregatício e usuário

- encerramento do vínculo empregatício ativo não inativa o usuário
  automaticamente;
- se houver usuário ativo vinculado à pessoa, o sistema gera alerta;
- destinatários são configurados pelo Admin;
- Admin avalia e inativa o usuário manualmente;
- usuário inativado perde acesso;
- RH não administra contas de usuário.

## 12. Autocadastro

- página pública;
- duas etapas: consulta de CPF e, depois, e-mail, senha e confirmação;
- CPF deve pertencer a funcionário com vínculo empregatício ativo;
- nome mascarado no formato `Danilo S. B.`;
- e-mail lowercase e exclusivo de `@cifraengenharia.com.br`;
- senha mínima de 8 caracteres;
- confirmação de e-mail obrigatória;
- mensagens públicas sempre genéricas;
- funcionário com qualquer usuário local vinculado não pode se cadastrar;
- pendência local válida por 24 horas, com histórico preservado e expiração sob
  demanda;
- somente uma pendência `PENDENTE` por funcionário e por e-mail;
- mesmo CPF e mesmo e-mail renova a pendência;
- mesmo CPF e outro e-mail é bloqueado;
- até 3 reenvios por janela de 24 horas; o envio inicial não conta;
- consulta de CPF limitada a 5 por IP em 15 minutos e 3 por CPF em 24 horas;
- IP resolvido no servidor por `x-vercel-forwarded-for`, primeiro
  `x-forwarded-for` e `x-real-ip`, com falha fechada;
- rate limit usa HMAC-SHA-256 com separação `ip:` e `cpf:`;
- nunca persistir IP ou CPF bruto na tabela de tentativas;
- `request_id` é obrigatório e idempotente;
- rate limit não se aplica ao envio final nem ao reenvio;
- a primeira etapa entrega somente nome mascarado e token opaco AES-256-GCM;
- token entre etapas expira em 15 minutos e usa
  `AUTH_REGISTRATION_STEP_SECRET` Base64 com no mínimo 32 bytes;
- o envio final revalida vínculo empregatício ativo e ausência de usuário local;
- vínculo confiável somente em `app_metadata.funcionario_id`;
- `user_metadata.signup_nonce` é temporário e nunca autoriza acesso;
- nenhum usuário local é criado antes da confirmação;
- usuário novo não recebe perfil automático;
- regras completas em `docs/autenticacao/CADASTRO_E_LOGIN.md`.

## 13. TDD

1. teste falha;
2. implementar o mínimo;
3. teste passa;
4. refatorar;
5. executar testes relacionados.

## 14. Banco

- Prisma Migrate é a única fonte de migrations;
- SQL complementar entra em migration Prisma;
- UUID nos relacionamentos;
- Decimal para dinheiro;
- exclusão lógica;
- concorrência por `versao`;
- alteração e auditoria na mesma transação.

## 15. Ambiente de desenvolvimento

- Supabase remoto compartilhado;
- qualquer desenvolvedor pode aplicar migrations;
- qualquer desenvolvedor pode criar e apagar dados;
- regra válida somente para desenvolvimento.

## 16. Proibições

Sem nova aprovação, não:

- mudar a stack;
- liberar leitura direta;
- criar policy ampla;
- adicionar perfil automático no cadastro;
- inativar usuário automaticamente quando RH inativar funcionário;
- dar acesso operacional de Licitações ao perfil Auditoria de Licitações;
- executar drafts Prisma e SQL sem revisão final;
- tratar decisão pendente como concluída.

## 17. Estados do usuário e senha temporária

### Estados locais

A tabela `usuarios` utiliza:

```text
AGUARDANDO_ACESSO
ATIVO
INATIVO
```

Não existe `PENDENTE_CONFIRMACAO` na tabela local.

Antes da confirmação do e-mail, pode existir uma conta ainda não confirmada no
Supabase Auth e existe uma pendência operacional em `cadastros_pendentes`. Ainda
não existe registro em `usuarios`, e a pendência não concede acesso.

### Sincronização inicial

Após a confirmação do e-mail:

- criar o usuário local;
- vincular ao funcionário;
- definir `status = AGUARDANDO_ACESSO`;
- não atribuir perfil automaticamente.

### Alteração de perfis

Mudanças em perfis e permissões devem valer na próxima requisição protegida.

### Usuário inativado

- bloquear no backend;
- tentar encerrar as sessões;
- não depender somente do logout.

### Senha temporária

- gerada pelo sistema;
- exibida uma única vez ao responsável;
- não enviada por e-mail;
- válida por 30 minutos;
- permite um único uso bem-sucedido;
- invalidada após 3 tentativas incorretas;
- nova geração invalida a anterior;
- usuário acessa somente a troca obrigatória de senha;
- após a troca, a credencial temporária deixa de valer.

### Recuperação de usuários comuns

Somente Admin pode iniciar a redefinição de senha de usuário comum.

### Recuperação da conta Admin

Existe somente uma conta Admin.

Usuários regulares autorizados recebem o perfil complementar:

```text
Recuperação do Admin
```

Esse perfil concede somente:

```text
admin.usuarios.redefinir_senha_admin
```

Um único usuário autorizado pode iniciar a redefinição.

Essa permissão não concede acesso ao módulo Administrador nem outras permissões administrativas.

## 18. Bootstrap, sessão e transições de acesso

### Bootstrap do usuário local

O registro local é criado de forma idempotente na primeira requisição autenticada
após a confirmação do e-mail.

Fluxo:

```text
Supabase Auth confirmado
→ /auth/confirm executa verifyOtp e mantém a sessão
→ primeira requisição autenticada usa getClaims
→ localizar usuário por auth_user_id
→ se não existir, validar vínculo do funcionário
→ criar com AGUARDANDO_ACESSO
```

Falha temporária do banco após `verifyOtp` preserva a sessão para recuperação
idempotente. Vínculo inconsistente ou usuário local `INATIVO` encerra somente a
sessão corrente e não cria nem reativa usuário.

### Transições automáticas

Para usuário regular:

```text
primeiro perfil ativo atribuído
→ ATIVO

nenhum perfil ativo restante
→ AGUARDANDO_ACESSO
```

A transição automática não pode retirar o estado `INATIVO`.

Usuário `INATIVO` somente volta mediante ação administrativa explícita.

Admin não depende de perfis para permanecer `ATIVO`.

### Login

Todo login passa por Server Action do Next.js.

O navegador não autentica diretamente pelo Supabase Client.

Depois de `signInWithPassword`, a identidade é validada por `getClaims()` e o
usuário local é localizado por `auth_user_id`. Não usar `getSession()` para
autorizar acesso.

- Admin `ATIVO` acessa rotas privadas sem funcionário ou perfil;
- regular `ATIVO` exige vínculo consistente com
  `app_metadata.funcionario_id`;
- `AGUARDANDO_ACESSO` segue para `/acesso-pendente`;
- `INATIVO`, inexistente ou conflitante é desconectado e bloqueado;
- o proxy apenas atualiza a sessão e não consulta Prisma ou permissões;
- logout encerra somente a sessão atual.

Rotas públicas atuais:

```text
/login
/cadastro
/cadastro/verifique-seu-email
/auth/confirm
/auth/confirmacao-invalida
```

A rota `/` é privada. Futuras rotas privadas usam o helper servidor ou o layout
do grupo privado. O layout autenticado e o dashboard inicial estão implementados;
os demais módulos permanecem desabilitados e identificados como `Em breve` até
receberem suas rotas e autorização próprias.

### Redefinição temporária

Ao gerar senha temporária:

- revogar todas as sessões existentes do usuário;
- substituir a credencial de autenticação;
- exigir nova redefinição se a temporária expirar;
- não restaurar automaticamente a senha anterior.

### Testes

Os testes de integração usam o schema PostgreSQL fixo:

```text
test
```

O schema `public` é destinado ao desenvolvimento manual.

### Conta Admin

Pode existir histórico de contas Admin inativas.

O banco permite somente uma conta com:

```text
tipo_usuario = ADMIN
status = ATIVO
```

O primeiro Admin foi criado em 31/07/2026. O mecanismo CLI temporário foi removido
e não deve ser recriado ou reutilizado. Novos Admins e operações administrativas
devem ocorrer exclusivamente por dentro do sistema. Nunca documentar credenciais,
e-mail ou Auth ID da conta criada.

## 19. Revisão do schema e migrations

O arquivo `docs/modelos/schema-prisma-v1.prisma` permanece um draft conceitual e
não é fonte executável. A fonte de verdade é `prisma/schema.prisma` junto das
migrations versionadas em `prisma/migrations/`.

Regras:

- não usar `db push` como substituto das migrations;
- não ativar preview feature sem aprovação;
- índices parciais e constraints especiais devem fazer parte da migration;
- não criar Admin com senha fixa em seed;
- testes automatizados nunca usam o schema `public`;
- alertas administrativos aguardam modelagem final e migration própria.

## 20. Decisões finais do Prisma V1

- utilizar Prisma ORM 7;
- utilizar generator `prisma-client`;
- gerar o client em `src/generated/prisma`;
- usar `@prisma/adapter-pg`;
- configurar CLI em `prisma.config.ts`;
- usar `DIRECT_URL` para migrations;
- usar `DATABASE_URL` na aplicação;
- armazenar `funcionario_id` em `app_metadata` do Supabase Auth;
- nunca usar `user_metadata` para esse vínculo;
- usar migrations incrementais:
  - `0001_core_admin_rh`;
  - `0002_licitacoes`;
  - `0003_cadastro_publico`;
  - `0004_remodelagem_funcionarios`;
  - `0005_campos_opcionais_funcionarios`;
  - alertas administrativos somente após a modelagem final;
- `0003_cadastro_publico` foi aplicada e validada nos schemas `test` e `public`;
- `0004_remodelagem_funcionarios` foi aplicada e validada somente no schema
  `test`; o schema `public` permanece na `0003`;
- `0005_campos_opcionais_funcionarios` foi aplicada e validada somente no schema
  `test`;
- não usar `db push`;
- não aplicar nenhuma migration sem revisão das variáveis e do banco alvo;
- não usar o mesmo banco para desenvolvimento e shadow database;
- testes automatizados usam schema `test`;
- a conta Admin não é criada pelo seed.

## 21. Modelagem de funcionários

- `Funcionario` representa a pessoa e mantém CPF único;
- endereço, contatos, sexo, deficiência e data de nascimento pertencem à pessoa;
- logradouro, endereço, bairro, cidade, telefone e celular são opcionais;
- idade não é persistida;
- vínculo empregatício pertence a `VinculoFuncionario`;
- código de vínculo é único e nunca pode ser reutilizado;
- vínculo ativo possui `data_desligamento = null`;
- somente um vínculo ativo por funcionário, protegido por índice único parcial;
- datas finais de experiência e prorrogação são armazenadas como importadas;
- data de desligamento, prazo e fim de experiência, prorrogação e seu fim são
  opcionais;
- cargo e contrato pertencem ao histórico `MovimentacaoFuncionario`;
- contrato, usado como centro de custo na movimentação, é opcional;
- somente uma movimentação atual por vínculo, protegida por índice único parcial;
- Cargo e Contrato usam FK `Restrict` nas movimentações;
- `Funcionario` preserva usuário, cadastros pendentes e relações como gestor e
  diretor de contratos;
- a migration `0004_remodelagem_funcionarios` aborta se encontrar registros
  legados em `funcionarios`, sem inventar conversão de dados.
