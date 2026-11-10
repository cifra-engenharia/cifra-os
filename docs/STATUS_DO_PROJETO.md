# Status do projeto

## Objetivo deste documento

Este arquivo registra um snapshot do estado conhecido da implementação.

Ele não é fonte normativa de regras de negócio, arquitetura ou segurança.

Quando houver divergência, valide o código, schema, migrations e ambiente
correspondente.

Pendências operacionais serão migradas futuramente para o Trello.

## Ambiente publicado

Em 06/10/2026, a branch `main` foi publicada na Vercel em
https://cifra-os.vercel.app. O projeto `cifra-os` usa Node.js 22.x, preset Next.js
e o comando de build `npm run prisma:generate && npm run build`. As variáveis de
produção usam o Supabase configurado localmente; `APP_URL` aponta para o domínio
publicado. As 13 migrations do schema `public` estavam atualizadas antes do deploy.

Após a publicação, `/login` e `/cadastro` responderam com HTTP 200; `/` e
`/administracao` redirecionaram para `/login` sem sessão; e
`/api/administracao/usuarios` respondeu com HTTP 401 sem autenticação.

A configuração e a validação reais de Site URL, Redirect URLs, SMTP e template de
confirmação no Supabase Auth continuam pendentes, conforme
[Cadastro e login](autenticacao/CADASTRO_E_LOGIN.md#7-orquestração-com-supabase-auth).

## Implementado

- Reenvio e falhas de notificação (ADM-031 / DAN-56), na branch
  `codex/dan-56-reenvio-notificacoes`, ainda sem commit: consulta operacional,
  autorização durável de uma tentativa, confirmação de risco e histórico
  cumulativo, preservando a política automática. Migration `0030` aplicada
  somente no Docker local; integrações no schema `test` e conferência pelo
  agente no schema `dev` com Mailpit. Contratos e roteiro em
  [Notificações](modulos/admin/NOTIFICACOES.md#conferência-e-reenvio-manual--dan-56).
  Aprovação humana, commit e publicação permanecem etapas pendentes.

- Redefinição administrativa de senha (ADM-013 / DAN-40), com entrega aprovada
  pelo usuário na branch `codex/DAN-40-redefinicao-senha`: ação no detalhe de outro
  regular, autorização no backend, confirmação/motivo, sessões e auditoria na
  mesma transação e exibição única. Não altera status/perfis nem a senha
  permanente do Supabase na emissão. Sem migration ou dependência nova.
  A disputa de foco entre drawer e diálogo foi reproduzida, corrigida com um
  único modal ativo e conferida no navegador. O usuário confirmou emissão,
  login temporário, troca obrigatória e exibição única em 03/11/2026 no Auth
  local. Consulta posterior em `dev` confirmou credencial `USADA`, HMAC anulado,
  obrigação removida e ausência de sessões anteriores à emissão.
  Após o usuário autorizar as correções das ressalvas, o resolver passou a usar
  exclusivamente a releitura atual para decidir acesso. O teste de locks
  sincroniza a transação e confere o bloqueador real; o de SMTP controla o relógio
  e cobre preparação lenta, entrega pendente e retomada. Integração em `feat/adm`
  e posterior merge/push da `main` autorizados. Resultados da revisão e situação
  efetiva da finalização/publicação na
  [DAN-40](https://linear.app/danilown/issue/DAN-40/adm-013-redefinicao-administrativa-de-senha).

- Recuperação do Admin (ADM-014 / DAN-38), na branch
  `codex/DAN-38-recuperacao-admin`, com entrega aprovada em 03/11/2026: permissão
  exclusiva para regular, emissão e avisos atômicos, sessões revogadas,
  idempotência e serialização com substituição/troca de senha. Sem migration
  ou dependência nova. Integrações locais em `test` passaram e os dois achados
  da revisão independente foram corrigidos e reavaliados. Em `dev`, login do
  responsável exclusivo e emissão pela interface foram conferidos pelo agente;
  o usuário confirmou a troca definitiva e a consulta do aviso em 03/11/2026.
  A conferência local posterior encontrou temporária usada, obrigação de troca
  removida e um único Admin ativo. SMTP local desativado; entrega persistida
  pendente e comportamento de falha coberto com transporte simulado em `test`.
  Integração autorizada na `feat/adm`; resultados da finalização na
  [DAN-38](https://linear.app/danilown/issue/DAN-38/adm-014-recuperacao-do-admin).
  Publicação em produção depende de autorização específica. Contrato em
  [Recuperação com senha temporária](autenticacao/RECUPERACAO_SENHA_TEMPORARIA.md#recuperação-exclusiva--dan-38).

- Substituição do Admin (ADM-015 / DAN-41): candidatura e
  sessão restrita, transferência atômica com auditoria, retomada/compensação e
  proteção diferida do último Admin. Migrations `0023`–`0025` aplicadas em
  `dev`/`test` no Docker novo `cifra-dan41-postgres`; ensaio com Auth local real
  concluído em 30/10/2026, com confirmação de senha/posse e novo login executados
  pelo usuário. Entrega aprovada em 30/10/2026; aplicação em `public` e merge na
  `main` autorizados. O resultado operacional da finalização é registrado na
  [DAN-41](https://linear.app/danilown/issue/DAN-41/adm-015-substituicao-do-admin-unico).
  Fluxo e limites em
  [Substituição do Admin](autenticacao/SUBSTITUICAO_ADMIN.md).

- Entrega SMTP (ADM-030 / DAN-57): outbox transacional por destinatário congelado,
  retry seguro, reservas persistidas, recuperação incerta, histórico e pendência
  sanitizados. Rota técnica Bearer em Node.js; Nodemailer com TLS na porta 465.
  Template institucional HTML, alternativa em texto e logo incorporado por CID;
  prévia real recebida e aparência confirmada pelo usuário em 29/10/2026.
  Migration `0022` validada em Docker local (`dev`/`test`) e aplicada no `public`
  de produção em 29/10/2026, com autorização e dispensa explícita de backup pelo
  usuário. Histórico e estruturas conferidos; nenhuma migration pendente.
  O servidor SMTP já configurado foi mantido por decisão do usuário; envio direto
  e fluxo com banco local foram validados, com recebimento confirmado e sem
  duplicação na repetição/reinício. Ativação, cron externo e validação desse SMTP
  a partir da Vercel permanecem
  pendentes; a futura validação manual na produção existente foi autorizada.
  Processamento desligado por padrão. Contrato em
  [Notificações](modulos/admin/NOTIFICACOES.md#entrega-de-e-mail--adm-030--dan-57).

- Política de eventos (ADM-029 / DAN-55): matriz obrigatória de recuperação do
  Admin e vínculo encerrado com usuário ativo, lista corporativa exclusiva do
  Admin, destinatários congelados, deduplicação e auditoria transacional. Migration
  aditiva `0021_eventos_notificacao` validada em Docker local (`dev`/`test`),
  sem aplicação em `public`. Envio/retry,
  tratamento de falhas e produtores de RH/recuperação continuam fora da entrega.
  Contrato em [Notificações](modulos/admin/NOTIFICACOES.md#catálogo-de-eventos--adm-029--dan-55).

- Notificações internas (ADM-028 / DAN-54): central própria, criticidade,
  leitura, arquivamento e contador no sino, com isolamento por destinatário e
  auditoria transacional. Migration `0016` validada em `test` e aplicada em
  `public` em 09/10/2026, com autorização e backup. Eventos, e-mail e retry ficam
  nas issues responsáveis. Fluxo em [Notificações internas](modulos/admin/NOTIFICACOES.md).

- Gerenciamento de perfis (ADM-010 / DAN-34), com unicidade normalizada,
  versões, confirmação do impacto e recálculo transacional do acesso dos usuários.
  Sem migration; fluxo em [Gerenciamento de perfis](modulos/admin/PERFIS.md).

- Central de pendências administrativas (ADM-020 / DAN-46), com filtros,
  histórico e atendimento autorizado; migration `0013` validada em `test` e
  aplicada em `public` em 02/10/2026, com autorização e backup. Fluxo em
  [Central de pendências](modulos/admin/CENTRAL_PENDENCIAS.md).

- Prisma ORM 7;
- `prisma.config.ts`;
- `prisma-client` com output explícito;
- `@prisma/adapter-pg`;
- `app_metadata.funcionario_id`;
- migrations incrementais;
- schema Prisma incorporado ao projeto;
- migrations SQL 0001, 0002, 0003, 0004 e 0005;
- seed idempotente em TypeScript;
- schema de testes `test`;
- constraints e índices parciais em SQL;
- somente um Admin ativo.
- fundação SSR do Supabase Auth;
- services, repositories, HMAC, rate limit e orquestração do cadastro público.
- primeiro Admin criado com sucesso em 31/07/2026 e mecanismo CLI encerrado.
- login e logout por Server Actions;
- validação de sessão por `getClaims` e usuário local;
- proteção da rota `/` e base reutilizável para futuras rotas privadas.
- layout autenticado responsivo com sidebar, topbar e drawer móvel;
- dashboard inicial com estados vazios e sem métricas fictícias;
- logout conectado ao layout privado.
- fundação server-side de autorização com helpers reutilizáveis;
- acesso total do Admin ativo e resolução aditiva das permissões de perfis
  ativos;
- autorização consultada a cada requisição, sem cache persistente e fora do
  proxy.
- módulo RH/DP — Cargos implementado com listagem, filtros, paginação, criação,
  edição, inativação, reativação e auditoria transacional.
- modelagem de funcionários separada entre pessoa, vínculo empregatício e
  histórico de cargo/centro de custo;
- módulo RH/DP de Funcionários implementado com ciclo cadastral, desligamento,
  readmissão, lotação, histórico, autorização e auditoria transacional;
- módulo de Licitações — Clientes implementado com listagem, busca, filtro por
  status, paginação, criação e edição em modal, inativação, reativação,
  autorização e auditoria transacional;
- módulo de Licitações — Contratos com consulta privada, listagem responsiva,
  filtros operacionais, paginação e redaction financeira no backend;
- TanStack Query configurado no layout privado para Cargos, Funcionários,
  Clientes, Contratos, Dashboard e módulos futuros, com cache de memória,
  paginação por query key e invalidação após escritas;

## Estado das migrations

```text
0001 a 0011   test e public
```

Os schemas `test` e `public` estão atualizados até a `0011`. Em 01/10/2026,
`public` já tinha as migrations até a `0009`; foram aplicadas a `0010` e a
`0011`, com autorização explícita, backup lógico das tabelas afetadas e
verificação somente leitura da preservação dos dados.

A aplicação da `0003_cadastro_publico` no `public`:

- criou `cadastros_pendentes` e `tentativas_cadastro_publico`;
- habilitou RLS nas duas tabelas;
- não criou policies públicas, para `anon` ou para `authenticated`;
- iniciou as duas tabelas sem registros;
- não criou conta no Supabase Auth, usuário local nem Admin.

## Cadastro público

Implementado:

- camada de serviço e persistência;
- HMAC-SHA-256 e rate limit;
- pendência operacional e auditoria;
- orquestração e gateway do Supabase Auth;
- rota `/auth/confirm` com `verifyOtp`;
- confirmação e recuperação idempotentes;
- bootstrap do usuário local por `getClaims`;
- formulário público em duas etapas com TanStack Form;
- Server Actions para consulta de CPF e envio final;
- token opaco autenticado entre as etapas, com validade de 15 minutos;
- resolução fechada do IP de origem para o rate limit;
- página genérica `/cadastro/verifique-seu-email`;
- páginas de acesso pendente, confirmação inválida e login funcional;
- testes unitários e de integração no schema `test`.

O gateway do Supabase foi testado somente com mocks. Nenhuma chamada real ao
Supabase Auth foi executada.

Ainda não validado em ambiente real:

- fluxo completo contra o Supabase Auth;
- configuração de Site URL, Redirect URLs, SMTP e template **Confirm signup**.

## Bootstrap do primeiro Admin

Concluído em 31/07/2026:

- o primeiro Admin já existe no Supabase Auth e na tabela local `usuarios`;
- nenhuma credencial, e-mail ou Auth ID é documentado;
- o comando npm, o entrypoint local e os módulos exclusivos foram removidos;
- o mecanismo CLI não deve ser utilizado novamente;
- novas contas e operações administrativas serão realizadas exclusivamente por
  dentro do sistema.

O dashboard e o layout autenticado foram implementados. O teste real do
autocadastro público continua dependendo da futura base de pessoas com vínculo
ativo e CPF do módulo RH/DP.

## Autorização server-side

Implementado:

- carregamento do usuário pela infraestrutura de sessão existente;
- `requireAuthenticatedUser`, `requireAdmin`, `requirePermission`,
  `requirePermissionContext` e `hasPermission`;
- verificações de qualquer permissão e de todas as permissões;
- união e deduplicação das permissões de múltiplos perfis ativos;
- bloqueio de perfis inativos, usuários sem acesso e permissões ausentes;
- erros controlados sem exposição de dados internos;
- testes unitários e de integração no schema `test`;
- ausência de chamadas reais ao Supabase nos testes.

O módulo RH/DP passou a consumir esta fundação nos cadastros de Cargos e
Funcionários, e Licitações passou a consumi-la no cadastro de Clientes e na
consulta de Contratos. As rotas e Server Actions usam somente as permissões
específicas já existentes no catálogo.

## Licitações — Clientes

Implementado:

- rota privada `/licitacoes/clientes` e consulta privada em
  `/api/licitacoes/clientes`;
- busca por nome, filtro por status e paginação determinística;
- criação e edição exclusivamente em modal, com validação Zod;
- CNPJ numérico/alfanumérico com máscara, validação e unicidade, consulta CNPJá
  autorizada e nome automático editável protegido contra sobrescritas (DAN-74);
- migration `0017_cliente_cnpj` validada em `test` e aplicada em `public` em
  09/10/2026, após aprovação, com backup e conferência de preservação dos clientes;
- inativação e reativação com confirmação, sem exclusão física;
- concorrência otimista por `versao`;
- unicidade normalizada entre registros ativos e inativos;
- orientação para reativar o cadastro quando o nome pertence a Cliente inativo;
- autorização pelas permissões `licitacoes.clientes.*` existentes;
- auditoria na mesma transação da escrita;
- interface responsiva com loading, vazio, resultado vazio de filtros, erro e
  feedback das ações;
- testes unitários, de interface, de rota e de integração no schema `test`.

## Licitações — Contratos

Implementado:

- rota privada `/licitacoes/contratos` e consulta privada em
  `/api/licitacoes/contratos`;
- busca por código, nome fantasia ou identificação formal;
- filtros por status do registro, situação, Estado, Cliente, Gestor, Diretor,
  status de vigência e semáforo;
- paginação determinística com preservação dos filtros na URL;
- `nomeFantasia` como rótulo operacional principal e `contrato` como
  identificação formal complementar;
- tabela desktop com rolagem horizontal e cartões responsivos em viewports
  menores;
- página própria de detalhes de cada Contrato, organizada em identificação,
  responsáveis, prazos e vigência, informações financeiras, garantias e outras
  informações;
- projeção financeira do detalhe protegida no repository e novamente redigida
  no DTO da API para os quatro campos sensíveis;
- ações apresentadas conforme permissões efetivas e estado do registro;
- inativação e reativação disponíveis na listagem e nos detalhes, com
  confirmação explícita, feedback e atualização da consulta;
- autorização server-side específica para cada transição, lock transacional,
  concorrência por versão e auditoria de antes/depois;
- página própria de edição para Contratos ativos, com código imutável,
  formulário preenchido, mensagens de validação e conflito;
- formulário-base compartilhado entre criação e edição, com campos obrigatórios
  identificados, DatePicker padronizado, contenção de overflow e ações
  responsivas;
- edição não financeira protegida por `licitacoes.contratos.editar`; campos
  financeiros somente são enviados quando visíveis e editáveis, exigindo também
  `licitacoes.contratos.editar_valor` no backend;
- concorrência otimista por `versao`, validação de vínculos ativos e auditoria
  de antes/depois na mesma transação da atualização;
- página própria de criação com campos formais, operacionais, financeiros,
  responsáveis, prazos, garantias e outras informações;
- criação protegida conjuntamente por `licitacoes.contratos.criar` e
  `licitacoes.contratos.editar_valor`;
- criação e edição independentes de configuração de vigência;
- código ativo protegido por lock transacional, validação de associações ativas
  e auditoria gravada na mesma transação do Contrato;
- valor contratual selecionado e retornado somente quando o usuário possui
  `licitacoes.contratos.visualizar_valores`, com máscara e explicação na
  interface quando não autorizado;
- autorização server-side obrigatória por
  `licitacoes.contratos.visualizar`;
- estados de loading, erro, cadastro vazio e resultado vazio de filtros;
- classificação derivada de vigência calculada pelo domínio no backend, com
  status, dias restantes e semáforo integrados à tabela e aos cartões;
- filtros derivados aplicados antes da paginação, sem duplicar o cálculo no
  frontend;
- apresentação neutra para `NAO_INICIADO` e `VENCIDO`, mantendo `VENCIDO` em
  cinza e sem semáforo;
- exportação CSV de Contratos pelos filtros atuais, sem paginação, limitada a
  10.000 linhas e protegida conjuntamente pelas permissões de consulta e
  visualização de valores;
- testes unitários de service e repository, testes de rota e interface e teste
  de integração no schema `test`.

## Licitações — Garantias do Contrato (DAN-76)

Implementado e validado localmente: coleção exclusiva em `ContratoGarantia`,
com campos opcionais, identidade e ordem preservadas, inclusão/remoção e desfazer
antes de salvar. Valores e remoções de itens salvos têm autorização financeira
no backend; contrato, garantias e auditoria compartilham a transação e a versão.
Detalhe e CSV representam todos os itens. Migration `0020_contratos_garantias`
aplicada em dev/test locais após confirmação de zero contratos; public e
revisão visual no navegador aguardam aprovação/revisão humana.

## Licitações — Auditoria

Implementado:

- página privada `/licitacoes/auditoria` e rota
  `/api/licitacoes/auditoria`;
- consulta limitada no backend ao módulo `LICITACOES`, com filtros por período,
  usuário, entidade, operação e Contrato;
- paginação, referências de filtro e detalhe anterior/posterior dos eventos;
- autorização obrigatória por `auditoria.visualizar_licitacoes`;
- redaction recursiva dos quatro campos financeiros em snapshots, payloads e
  diffs quando faltar `licitacoes.contratos.visualizar_valores`;
- estados de loading, vazio, erro e ausência de permissão;
- testes com nenhuma, uma e ambas as permissões e integração com eventos reais
  de Clientes, criação, edição, inativação e reativação de Contratos e
  eventos históricos de configuração de vigência.

## Licitações — Vigência fixa

Implementado em 09/10/2026:

- cálculo único no backend: 0–60 dias vermelho/A vencer, 61–90 amarelo/A vencer,
  acima de 90 verde/Regular, usando o dia civil de America/Sao_Paulo;
- preservados os estados neutros de não iniciado, vencido e datas incompletas;
- removidos configuração, drawer, endpoint, Server Actions e nível de alerta;
- migration `0019_vigencia_fixa` remove campo, tabela, enums e permissões exclusivos;
- auditorias históricas preservadas e cadastro independente de configuração;
- migration aplicada no Docker local (`dev` e `test`); `public` aguarda finalização.

## RH/DP — Cargos

Implementado:

- rota privada `/rh-dp/cargos`;
- busca por nome, filtro por status e paginação;
- criação e edição com validação Zod;
- inativação e reativação sem exclusão física;
- concorrência otimista por `versao`;
- unicidade normalizada no service com advisory lock transacional;
- preservação das movimentações já vinculadas durante a inativação;
- validação reutilizável que admite somente cargo ativo em novas movimentações;
- auditoria na mesma transação da escrita;
- interface responsiva com estados de carregamento, vazio e erro;
- testes unitários e de integração no schema `test`.

O schema atual não possui constraint de unicidade para o nome do cargo. A
migration `0004` não altera essa limitação; escritas externas ao service não têm
a mesma proteção e não são permitidas. O reforço dessa regra diretamente no
PostgreSQL fica como evolução de banco.

## RH/DP — Funcionários

Implementado:

- rota privada `/rh-dp/funcionarios`;
- busca por nome, CPF ou código, filtros e paginação;
- cadastro e edição da pessoa com CPF único e concorrência por `versao`;
- primeira admissão, edição do vínculo, desligamento e readmissão com novo
  código;
- movimentação inicial e alteração histórica de cargo e centro de custo;
- validação de Cargo e Contrato ativos quando informados;
- histórico completo de vínculos e movimentações;
- autorização com as permissões `rh.funcionarios.*` existentes;
- auditoria na mesma transação, sem detalhes pessoais sensíveis;
- interface responsiva com loading, vazio e erro;
- testes unitários e de integração no schema `test`.

O código do vínculo é imutável na interface e no service para preservar a regra
de não reutilização. Idade é derivada da data de nascimento e não é coluna.

## Administração — Configurações tipadas

Implementado:

- catálogo oficial definido em código, sem criação livre pela interface;
- tipos boolean, integer, decimal, string, enum e date;
- validação de tipo, limites e valor padrão ao registrar definições;
- persistência somente das sobrescritas na tabela `configuracoes`;
- fallback explícito para o padrão quando não existe sobrescrita;
- endpoint e página privados com cache HTTP `no-store`;
- autorização de leitura e permissão de alteração por definição;
- advisory lock por chave e concorrência otimista por `versao`;
- auditoria na mesma transação da criação ou atualização;
- estados de carregamento, erro, catálogo vazio e edição sem permissão;
- RLS habilitada sem policies de acesso pela Data API;
- testes unitários e de integração no schema `test`.

O catálogo publica as seis definições de Segurança: validade e tentativas de
senha temporária, timeout e duração máxima de sessão, tamanho mínimo e
complexidade da senha. Alterações exigem confirmação, autorização específica e
auditoria `ALTA`. O cadastro já consome a política de senha; a sessão captura os
limites vigentes e os aplica no backend. A infraestrutura de senha temporária
consome esse contrato, guarda somente HMAC, limita tentativas, revoga snapshots
de sessões na emissão e exige troca de senha após o primeiro acesso.

As migrations `0007_configuracoes_tipadas`, `0008_configuracoes_rls`,
`0009_configuracoes_seguranca` e `0010_senha_temporaria` estão aplicadas em
`test` e `public`.

## Administração — Auditoria administrativa

Implementado na ADM-016 / DAN-42: resumo controlado, projeções validadas de
before/after, proteção de secrets e contrato compartilhado de correlação,
consumidos pelas escritas administrativas existentes. Falhas de auditoria
propagam para rollback local. A migration `0011_auditoria_administrativa`
foi aplicada nos schemas `test` e `public`, preservando eventos antigos.
Consulta administrativa, retenção e integração de funcionalidades futuras
continuam nas respectivas issues. Detalhes em [Auditoria](AUDITORIA.md).

## Pendências conhecidas — temporário

> Esta seção será descontinuada após a migração das pendências
> para o Trello. O Trello será a fonte operacional do backlog.

- modelagem física dos alertas administrativos;
- validação operacional do cadastro com Supabase Auth;
- estratégia operacional da shadow database;
- métricas e atalhos reais, após a ativação dos módulos correspondentes;
- importação CSV e exportação de funcionários;
