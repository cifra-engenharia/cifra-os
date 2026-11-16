# Changelog

## 16/11/2026 — Continuação da regressão DAN-62

- Consolidadas evidências de login/troca obrigatória, recuperação e substituição
  autorizada do Admin local; sucessor ativo, anterior inativo e sessões conferidas.
- Registrados 30 testes de e-mail/reconciliação e suíte final com 1.232 testes
  aprovados; revisão independente satisfeita. Usuário aprovou testes locais
  e autorizou os três commits em 16/11. Publicação permanece separada.

## 13/11/2026 — Regressão administrativa em andamento — DAN-62

- Registrados matriz, comandos e resultados reais da regressão do módulo entregue.
- Consultas administrativas verificadas em navegador interno em background;
  exclusões aprovadas e cenários ainda pendentes explícitos no relatório.
- Registrada correção autorizada da apresentação de acesso negado, preservando
  permissões; contrato de autorização documenta alcance e limites.
- Suítes completas separadas passaram com 1.229 unitários e 351 integrações;
  causa das falhas anteriores continua não comprovada, com diagnóstico preservado.
- Documentadas correção autorizada de origem em Pendências e validações manuais
  de usuário/perfis/status/e-mail e atendimento sintéticos. Cenários sensíveis
  ainda pendentes impediam declarar validação completa naquela rodada.

## 12/11/2026 — Repetição segura das operações críticas — DAN-61

- Consolidada a matriz dos quatro fluxos, com chaves, autorização, concorrência
  e retomada; preservada a exceção do reenvio SMTP incerto com aceite explícito.
- Documentada a preservação da solicitação de substituição após erro e a
  cobertura integrada entre produtores, reconciliação e reenvio.
- Sem migration ou publicação; aprovação local permanece separada da produção.

## 12/11/2026 — Consulta de auditoria administrativa — DAN-43

- Documentados filtros, detalhe sanitizado, autorização, retenção e CSV.
- Registrada decisão de retirar XLSX desta entrega, sem dependência nova.
- Atualizado o status com testes, build e conferência local concluídos, revisão
  independente sem pendências e aprovação humana da entrega. Evidências de
  integração e publicação serão registradas na DAN-43 no Linear.

## 10/11/2026 — Correção e validação completa dos testes locais

- Fixtures de Admin isoladas por rollback, sem apagar usuários existentes.
- Conferência de migrations versionadas, contagens relativas ao estado inicial
  e preparação do seed antes da prova de idempotência.
- Sincronização explícita da resposta assíncrona no teste de edição de contrato.
- Concorrência verificada entre conexões PostgreSQL reais antes da leitura.
- 1.420 testes passaram; lint/typecheck aprovados e 39 tabelas dev preservadas.
- Revisão independente concluída; nenhuma operação em produção ou commit.

## 10/11/2026 — Ambiente local unificado

- Configuração real DEV/TEST/PROD em um único .env ignorado pelo Git.
- npm run dev inicia Docker e Next; preserva volume e não aplica migrations.
- Atualizados ambientes, Docker, testes e ADR-026; arquivos antigos arquivados.
- Mudança local, sem publicação ou operação em produção.

## 10/11/2026 — Curadoria da documentação

- Índice separa contratos vigentes, operação, escopo futuro e documentos históricos.
- Status baseado na main local até `6c58a74`, distinguindo implementação, registros
  de validação e estado de produção não consultado. Linear é a fonte operacional.
- Corrigidas orientações de ambiente/migrations, stack, estrutura e testes;
  ADR de vigência marcada como substituída e gestão SMTP relacionada à DAN-53.
- Pendências revisadas sem transformar lacunas de evidência em decisões novas.
- Propostas e registros V1 preservados e identificados como históricos.

## 03/11/2026 — Redefinição administrativa de senha — DAN-40

- Corrigida a decisão de sessão após a política: tipo, status, vínculo e troca
  obrigatória usam a releitura atual, preservando a identidade do snapshot.
- Corrigidas verificações instáveis: locks por conexão/bloqueador real e relógio
  controlado na integração de SMTP, incluindo adiamento e retomada da entrega.
- Documentados autorização específica, confirmação, motivo opcional e alvos
  protegidos, preservando status e perfis.
- Emissão reutiliza a senha temporária existente, com sessões e auditoria
  atômicas, resposta sem cache e apresentação única fora dos caches da interface.
- Diálogo e drawer usam um único modal ativo para preservar foco e interação.
  Validação local e revisão são registradas na própria issue; produção segue
  autorização separada após aprovação dos testes.

## 03/11/2026 — Recuperação exclusiva do Admin pronta para revisão

- Documentados acesso do perfil exclusivo sem dashboard, rejeição do próprio
  Admin, confirmação e detecção de tela desatualizada.
- Emissão registra avisos obrigatórios, auditoria e sessões na mesma transação;
  retry não revela o segredo e entrega inicial acontece após o commit.
- Ordem de locks alinhada com a substituição e a troca obrigatória de senha.
  Snapshot registra aprovação da entrega, revisão independente concluída e troca
  definitiva/aviso confirmados pelo usuário no Docker local.

## 03/11/2026 — Aprovações separadas para testes e produção

- `AGENTS.md` exige validação de features e fixes no Docker local e aprovação
  explícita dos testes antes de solicitar autorização de aplicação em produção.
- `AMBIENTES.md` alinhado: aprovação da entrega/testes não autoriza automaticamente
  deploy, migrations ou merge que dispare deploy, inclusive em tarefas avulsas.

## 30/10/2026 — Docker local reproduzível

- Preparação avulsa com Compose, PostgreSQL/Auth, gateway e caixa de e-mails local.
- Documentados comandos, persistência, credenciais ignoradas pelo Git e contas
  sintéticas Admin/regular em dev, separadas das integrações em test.
- Registradas incompatibilidades da suíte existente com o guard do último Admin
  e a lista histórica de migrations; infraestrutura não equivale a suíte aprovada.
- Na revisão de 03/11, URLs locais passaram a aceitar somente `schema` único,
  impedindo sobreposição de host, porta ou credenciais por parâmetros adicionais.

## 30/10/2026 — Aprovação da substituição do Admin

- Entrega da DAN-41 aprovada pelo usuário, com autorização posterior para aplicar
  suas três migrations no `public` do Supabase e integrar na `main`.
- Snapshot e fluxo remetem à issue para os resultados de banco e Git da
  finalização, separados das evidências do ensaio local.

## 30/10/2026 — Validação real local da substituição do Admin

- Auth local preparado com GoTrue `v2.197.0`, banco dedicado e gateway HTTP;
  migrations e seed aplicados também em `dev`, sem alterar o ambiente compartilhado.
- Navegador validou e-mail ocupado, temporária, isolamento, reemissão, cancelamento
  e nova preparação. O usuário executou senha definitiva, posse e novo login.
- Agente conferiu sucessor ativo, anterior inativo/bloqueado, sessões revogadas,
  auditoria alta, marcador no Auth e preservação da conta regular e seus vínculos.
- Documentação do fluxo, ambientes, ADR-021 e snapshot atualizados; entrega ainda
  sem commit, aguardando aprovação humana para finalização.

## 30/10/2026 — Substituição do Admin em validação

- Documentado o fluxo da DAN-41, com candidatura separada, sessão restrita,
  senha/posse anteriores à promoção e troca local com auditoria atômica.
- ADR-021 atualizada e ADR-027 registra consistência com Auth, marcadores de
  operação/tentativa, resultados incertos e retomada sem guardar senha definitiva.
- Migrations `0023`–`0025` em `test`; Docker de teste substituído por autorização
  do usuário. Ensaio manual com Auth local e aplicação em `public` pendentes.

## 30/10/2026 — Validação de e-mail e agendamento na Vercel

- envio manual pela Vercel aceito, recebido e repetido sem novo envio;
- cron-job.org ativado a cada cinco minutos com autorização específica;
  limitação de certificados HTTPS do executor apresentada ao usuário;
- função em `iad1` e janela inicial de dois segundos identificadas no diagnóstico;
  a antiga identificação de região de entrada não comprovava o destino da função;
- região padrão das funções alterada para `gru1`, com autorização e redeploy
  do mesmo `ae814dc`; primeira chamada do cron entregou a pendência preservada;
- recebimento confirmado pelo usuário; ciclo seguinte preservou uma tentativa,
  um histórico e uma auditoria, sem novo envio;
- NOTIFICACOES.md e ADR-023 atualizadas; processamento permanece ativo em
  produção por decisão do usuário. Nenhuma alteração de código ou migration.

## 29/10/2026 — Espera da conexão inicial de notificações

- diagnóstico publicado identificou `P2028` antes da primeira tentativa SMTP;
- espera inicial de 500 ms reproduziu falha na abertura da transação;
- reserva global passa a admitir dois segundos para a conexão inicial, dentro
  do orçamento de 20 segundos; demais transações mantêm seus limites;
- integração local cobre abertura lenta e preservação da espera de liberação;
  reparo ainda aguarda publicação e validação manual na Vercel.

## 29/10/2026 — Diagnóstico da validação Vercel

- ativação contínua em Production autorizada pelo usuário; deploy Ready;
- teste manual retornou 503 antes de qualquer tentativa SMTP persistida;
- diagnóstico interno por etapa e códigos permitidos, sem erros brutos ou
  mudança no contrato HTTP; publicado no commit `93f0897` após autorização;
- entrega de e-mail pela Vercel e cron continuam pendentes.

## 29/10/2026 — Entregas SMTP persistidas

- decisão final do usuário mantém o SMTP já configurado, após avaliação de
  HostGator/Google; host explícito obrigatório, sem fallback para outro provedor;
- DAN-57: criação transacional sem backfill, reservas, retry e resultados incertos;
- template institucional escolhido pelo usuário: HTML escapado, alternativa em
  texto, logo por CID e acesso por `APP_URL` validada; sem imagens externas;
  prévia autorizada recebida, com aparência confirmada pelo usuário;
- rota técnica Bearer, configuração privada e limites operacionais documentados;
- ADR-023 atualizada; migration `0022` validada no Docker local e aplicada no
  `public` de produção com autorização e dispensa explícita de backup pelo
  usuário; histórico, RLS, constraints, índices e reserva inicial conferidos;
- envio direto e fluxo completo no Docker local validados, com recebimento
  confirmado, persistência entre processos e ausência de reenvio na repetição;
- validação Vercel e cron externo continuam pendentes; usuário autorizou o futuro
  teste manual na produção existente, sem exigir outro ambiente.

## 21/10/2026 — Política dos eventos de notificação

- DAN-55: catálogo dos dois eventos obrigatórios, contrato interno com UUID
  estável, snapshot de política/destinatários e integração futura de entrega;
- lista corporativa de RH editável somente pelo Admin, com normalização,
  validação, versão e auditoria; ausência da lista preserva ERP e avaliação;
- migration aditiva `0021_eventos_notificacao` e RLS sem policies;
  nenhuma aplicação em `public` nesta entrega.

## 07/10/2026 — Notificações internas

- ADM-028 / DAN-54: contrato interno de criação, central por destinatário,
  leitura, arquivamento após leitura, criticidade e contador no sino;
- autorização no service, concorrência e auditoria transacional sanitizada,
  sem emissão HTTP, produtores de negócio, entrega externa ou retry;
- migration aditiva `0016_notificacoes_internas` validada somente em `test`,
  com RLS sem policies; aplicação em `public` exige procedimento separado.

## 07/10/2026 — Aplicação da migration de secrets

- `0015_secrets` aplicada em `public` após autorização explícita do usuário e
  backup local restrito do histórico de migrations;
- conferidos 11 campos, 11 constraints, RLS habilitada sem policies e tabela
  vazia; preservadas as 26 tabelas anteriores e os 14 registros do histórico;
- Prisma confirmou as 15 migrations em dia, sem provisionar chaves reais.

## 06/10/2026 — Serviço criptográfico de secrets

- ADM-026 / DAN-52: envelope AES-256-GCM, autorização interna por consumidor
  e persistência separada das configurações comuns, conforme ADR-025;
- configuração externa versionada das chaves, leitura de envelopes anteriores
  e procedimento de guarda/restauração documentados em `SECRETS.md`;
- migration aditiva `0015_secrets` aplicada somente em `test`, com RLS sem
  policies; KMS, rotação completa e gestão administrativa ficam nas próximas issues.

## 02/10/2026 — Gerenciamento de perfis

- ADM-010 / DAN-34: cadastro, consulta, edição e status de perfis documentados,
  com permissões independentes e confirmação de usuários afetados;
- comparação de nomes por caixa/espaços, versões e coordenação concorrente com
  criação manual de usuário, preservando dados e seguindo a ADR-017;
- auditoria e recálculo de acesso na mesma transação, sem migration ou alteração
  no Supabase Auth.

## 02/10/2026 — Central de pendências administrativas

- ADM-020 / DAN-46: fluxo da central, permissões por operação, comentários
  imutáveis, responsáveis elegíveis e resolução com descrição opcional;
- reabertura manual cria sucessor com contador zero, sem ocorrência fictícia,
  preservando a cadeia, o histórico e a proteção contra concorrência;
- migration `0013_central_pendencias` validada em `test` e depois aplicada em
  `public` com autorização explícita e backup lógico das 25 tabelas; os 223
  registros anteriores foram preservados e RLS sem policies foi conferida.

## 01/10/2026 — Auditoria administrativa

- ADM-016 / DAN-42: contrato central de eventos, resumo controlado,
  projeção de snapshots, proteção integral de secrets e correlação;
- integração dos fluxos existentes e rollback da escrita local documentados;
- migrations `0010` e `0011` também aplicadas em `public` por autorização
  explícita, após backup lógico; verificados 33 eventos antigos intactos,
  índice de correlação e RLS sem policies na nova tabela de tentativas;
- arquitetura, política de dados em logs e ADR-024 atualizadas.

## 29/09/2026 — Substituição do Admin único

- DAN-41: conta separada e candidatura sem acesso operacional aprovadas;
- sucessor define senha definitiva e confirma posse antes da troca atômica;
- anterior permanece ativo em falha/expiração e fica inativo histórico após
  conclusão; decisão registrada na ADR-021, sem implementação.

## 29/09/2026 — Redefinição administrativa de senha

- DAN-40: aprovada autorização por Admin ou `admin.usuarios.redefinir_senha`
  para outros usuários regulares, preservando o fluxo exclusivo da conta Admin;
- mantidas revogação das sessões locais e troca obrigatória, sem substituição
  imediata da senha permanente no Supabase Auth;
- decisão registrada, sem implementação; auditoria DAN-42 ainda pendente.

## 28/09/2026 — Entrega por SMTP HostGator

- DAN-57: Nodemailer, SMTP HostGator/cPanel, variáveis privadas na Vercel e
  cron-job.org a cada 5 minutos aprovados e registrados na ADR-023;
- pendências persistidas e resultados incertos sem reenvio automático;
- decisão registrada, sem instalação, implementação ou configuração externa.

## 28/09/2026 — Política inicial de notificações

- regras da DAN-55 aprovadas para recuperação do Admin e vínculo encerrado
  com usuário ativo; destinatários, canais obrigatórios, novas tentativas e
  prevenção de duplicação registrados;
- recuperação do Admin passa a depender da entrega por e-mail da DAN-57;
- decisão registrada, sem implementação; infraestrutura e integração do RH
  continuam pendentes.

## 28/09/2026 — Alteração administrativa de e-mail

- política da DAN-35 aprovada: contas regulares, autorização por
  `admin.usuarios.editar`, confirmação pelo responsável e troca direta;
- encerramento dos acessos na aplicação, compensação e bloqueio por
  inconsistência documentados; conta Admin e revogação global no provedor
  permanecem fora do contrato;
- decisão registrada, sem implementação neste ciclo.

## 28/09/2026 — Regra automática de status por perfis

- aprovação registrada na ADR-017 para primeiro/último perfil e efeitos de
  inativação/reativação de perfis utilizados;
- confirmação de impacto, preservação de usuários inativos e exceção do Admin
  explicitadas para orientar DAN-34, DAN-36 e DAN-33;
- registro de decisão, sem implementação dos fluxos neste ciclo.

## Administração — Configurações de segurança

- seis políticas oficiais, defaults, limites e momentos de aplicação
  registrados;
- confirmação server-side e auditoria `ALTA` definidas para toda alteração;
- timeout de quatro horas e duração absoluta de oito horas aplicados no backend
  com snapshot por sessão;
- política de senha integrada ao cadastro, com mínimo padrão de oito caracteres;
- migration `0009_configuracoes_seguranca` registrada como aplicada somente no
  schema `test`.

## Administração — Configurações tipadas

- catálogo oficial em código registrado como fonte das definições;
- tipos, defaults, limites, módulos proprietários, permissões e momentos de
  aplicação documentados;
- persistência limitada às sobrescritas e fallback para o valor padrão
  descritos;
- autorização por definição, concorrência otimista e auditoria transacional
  registradas;
- migrations `0007_configuracoes_tipadas` e `0008_configuracoes_rls`, com RLS
  sem policies amplas, registradas como aplicadas somente no schema `test`;
- página e endpoint privados de configurações adicionados ao estado do projeto.

## Menu de perfil da sidebar

- identificação sanitizada passou a acionar um menu acessível na sidebar;
- avatar sem foto usa as iniciais autorizadas `AD` ou `UR`;
- troca explícita entre Claro e Escuro foi movida para o menu, preservando a
  preferência local já existente;
- logout permanece ligado à mesma Server Action e encerra somente a sessão
  local;
- botão de logout separado removido do rodapé da sidebar.

## Tema claro e escuro global

- modo Claro mantido como padrão, sem seguir automaticamente o tema do sistema;
- escolha explícita entre Claro e Escuro persistida no navegador;
- preferência aplicada antes da hidratação para evitar troca visual perceptível;
- tokens semânticos de fundo, texto, superfícies, bordas, foco, estados e
  feedbacks aplicados à interface já implementada;
- autenticação, layout privado, módulos, loading, erro e componentes
  compartilhados adaptados aos dois temas;
- contraste dos botões principais, foco visível e estados desabilitados
  preservados.

## Flyout da sidebar compacta

- módulos com subitens passaram a abrir o painel lateral por clique;
- painel flutuante alinhado ao topo do item, fora da área recortada da sidebar;
- fechamento por segundo clique, navegação, clique externo, saída de foco ou
  tecla `Escape`;
- estado `aria-expanded`, associação por `aria-controls` e foco por teclado
  preservados.

## Cache privado com TanStack Query

- TanStack Query instalado e configurado no layout autenticado compartilhado;
- leituras de Cargos e Funcionários migradas para Route Handlers GET privados,
  com autorização server-side e respostas HTTP `no-store`;
- filtros e paginação passam a compor as query keys, preservando consultas
  frescas durante a navegação entre views;
- Server Actions continuam responsáveis pelas escritas e a interface invalida
  as famílias de queries impactadas após sucesso;
- Dashboard integrado ao mesmo provider, sem requisições fictícias enquanto não
  houver métricas reais;
- padrão registrado para os próximos módulos.

## Container compartilhado das views privadas

- `PageContainer` registrado como moldura padrão das novas views privadas;
- largura máxima de 1400 px, paddings responsivos e espaçamento vertical
  centralizados em um único componente;
- views e estados de carregamento de Cargos e Funcionários alinhados ao mesmo
  container.

## RH/DP — Funcionários

- rota privada `/rh-dp/funcionarios` registrada como implementada;
- listagem, busca, filtros, paginação e histórico documentados;
- cadastro de pessoa e vínculo, edição, desligamento, readmissão e alteração de
  lotação documentados;
- obrigatoriedade e nulabilidade alinhadas ao schema atual;
- permissões existentes e acesso total do Admin ativo registrados;
- auditoria transacional sem dados pessoais sensíveis documentada;
- importação CSV e exportação mantidas como pendentes;
- schema Prisma, migrations, seed e catálogo de permissões mantidos inalterados;
- testes unitários e de integração no schema `test` registrados;
- campos de nascimento, admissão e datas finais de experiência registrados com
  `DatePicker`, seletores de mês e ano lado a lado e sem setas de navegação;
- data de desligamento mantida com o controle nativo de data do navegador;
- componentes compartilhados `DatePicker` e `Calendar`, seus testes e a
  dependência `react-day-picker` restaurados após revisão da interface;
- `date-fns` preservado para formatação e manipulação de datas.

## RH/DP — Remodelagem de funcionários

- `Funcionario` passou a representar a pessoa com CPF único e dados pessoais,
  sem idade persistida;
- vínculos empregatícios históricos foram separados em `VinculoFuncionario`;
- lotação e histórico de Cargo/Contrato foram separados em
  `MovimentacaoFuncionario`;
- índices únicos parciais passaram a proteger um vínculo ativo por pessoa e uma
  movimentação atual por vínculo;
- migration `0004_remodelagem_funcionarios` passou a abortar diante de qualquer
  funcionário legado, sem conversão automática;
- `0004` aplicada e validada somente no schema `test`; `public` mantido na
  `0003`;
- campos pessoais e de experiência indicados foram tornados opcionais pela
  `0005_campos_opcionais_funcionarios`, aplicada somente no schema `test`;
- data de desligamento e centro de custo permaneceram opcionais;
- autocadastro atualizado para exigir vínculo empregatício ativo;
- vínculo `Usuario → Funcionario` e regras do Admin preservados;
- naquele ciclo de remodelagem, telas, CRUD, CSV, resolução por nome,
  autorização e seed permaneceram fora do escopo.

## Navegação recolhível da sidebar

- módulos com subdivisões passaram a iniciar recolhidos, mantendo aberto o grupo
  correspondente à rota atual;
- expansão independente permite manter vários módulos abertos simultaneamente;
- setas à direita e linhas verticais passaram a sinalizar a hierarquia;
- área dos módulos ganhou rolagem interna com scrollbar invisível;
- identificação do usuário e logout permanecem fixos e sobrepostos no rodapé da
  sidebar;
- setas dos módulos foram alinhadas à extremidade direita, o rodapé ficou sem
  sombra e os hovers da navegação passaram a usar amarelo claro explícito;
- controles desktop e mobile de abertura da sidebar passaram a usar hover e
  feedback de clique em amarelo.

## Refinamento da topbar autenticada

- busca e notificações alinhadas ao mesmo container horizontal da main;
- topbar e main passaram a compartilhar o contêiner de rolagem, eliminando a
  diferença de largura causada pelo scrollbar;
- topbar mantida fixa durante a rolagem do conteúdo;
- avatar com iniciais removido da topbar;
- identificação do usuário preservada somente na sidebar.

## RH/DP — Cargos

- rota privada `/rh-dp/cargos` registrada como implementada;
- busca, status, paginação e ciclo de criação, edição, inativação e reativação
  documentados;
- permissões existentes `rh.cargos.*` vinculadas às operações;
- Admin ativo mantido como exceção de acesso total;
- auditoria transacional, concorrência otimista e preservação dos vínculos com
  funcionários registradas;
- limitação atual da unicidade do nome sem constraint de banco explicitada;
- interface responsiva e navegação de RH/DP atualizadas;
- selects nativos de status e categoria substituídos pelo componente shadcn
  baseado em Radix Select;
- testes unitários e de integração no schema `test` documentados;
- nenhuma migration, seed ou alteração do schema Prisma realizada.

## Fundação server-side de autorização

- identidade autenticada reutilizada a partir do serviço de sessão existente;
- Admin ativo registrado com acesso total, sem funcionário, perfil ou permissão;
- permissões de perfis ativos registradas como aditivas e deduplicadas;
- perfis inativos e estados sem acesso registrados com falha fechada;
- helpers servidores de autenticação, Administração e permissões documentados;
- verificações de uma, qualquer ou todas as permissões consolidadas;
- ausência de cache persistente e efeito na requisição seguinte confirmados;
- autorização mantida fora do proxy;
- testes unitários e de integração no schema `test` registrados;
- fundação registrada como consumida pelo módulo RH/DP — Cargos.

## Dashboard e layout autenticado

- layout privado responsivo registrado como implementado;
- sidebar fixa no desktop e drawer com overlay no mobile documentados;
- topbar, identificação sanitizada e logout da sessão atual registrados;
- Dashboard, RH/DP — Funcionários e RH/DP — Cargos definidos como itens
  navegáveis no estado atual;
- Licitações e Administração mantidos como `Em breve`, sem rotas vazias;
- quatro resumos, visão geral, status dos módulos, atividades e atalhos
  registrados com estados vazios;
- ausência intencional de métricas, gráficos e atividades fictícias confirmada;
- próximos passos organizados por módulo.
- topbar alinhada à superfície cinza-clara do conteúdo;
- identificação textual removida da topbar, mantendo somente o avatar de
  iniciais;
- controle de recolhimento da sidebar no desktop documentado.

## Login, logout e rotas privadas

- formulário de login por Server Action registrado como implementado;
- autenticação por `signInWithPassword` e validação por `getClaims()` registradas;
- redirecionamentos de Admin ativo, regular ativo, acesso pendente e bloqueios
  documentados;
- independência do Admin em relação a funcionário e perfil confirmada;
- rota `/` registrada como privada e lista de rotas públicas consolidada;
- proxy mantido somente para atualização da sessão, sem Prisma ou permissões;
- logout da sessão atual documentado;
- dashboard, layout autenticado e botão visual de logout implementados.

## Bootstrap do primeiro Admin

- primeiro Admin registrado como criado em 31/07/2026;
- ausência de credenciais, e-mail e Auth ID na documentação confirmada;
- comando npm, entrypoint local e módulos exclusivos registrados como removidos;
- mecanismo CLI registrado como encerrado e não reutilizável;
- novas contas e operações administrativas direcionadas para dentro do sistema;
- dashboard e layout autenticado registrados como marco concluído;
- dependência do autocadastro em relação à futura base de funcionários mantida.

## Identidade e tema visual

- nome institucional consolidado como `CIFRA OS`;
- destaques verdes do layout autenticado substituídos por amarelo claro, usando
  a mesma família cromática das telas de autenticação e da marca CIFRA;
- placeholder textual `CO` substituído pela logo oficial da CIFRA na barra
  institucional;
- componente reutilizável `CifraLogo` definido como fonte para novos usos da
  marca no sistema;
- modo claro definido como padrão;
- modo escuro deixou de seguir automaticamente o sistema operacional;
- ativação futura do modo escuro vinculada ao botão da sidebar, por meio da
  classe `.dark`.
- controle de expansão movido para o cabeçalho da sidebar, ao lado da marca;
- estado compacto de 96 px documentado com ícones persistentes, tooltips e
  painéis laterais para módulos com subdivisões.
- painéis compactos limitados ao módulo apontado e às suas próprias subdivisões;
- transição da marca e do controle sincronizada com a expansão da sidebar.
- barra institucional global de 48 px registrada acima da sidebar e do conteúdo;
- marca `CIFRA OS` centralizada e controle da sidebar movido para a nova barra;
- cabeçalho interno da sidebar removido para aproximar os links do topo útil.

## Atualização do cadastro público

- cadastro público em duas etapas detalhado;
- pendência operacional local de 24 horas oficializada;
- rate limit por IP e CPF com HMAC-SHA-256 oficializado;
- regras de `request_id`, locks e concorrência documentadas;
- vínculo por `app_metadata.funcionario_id` mantido como fonte confiável;
- nonce temporário em `user_metadata.signup_nonce` documentado;
- compensações e auditoria do fluxo consolidadas;
- migration `0003_cadastro_publico` aplicada nos schemas `test` e `public`;
- tabelas de cadastro público iniciadas vazias, com RLS habilitada e sem policies
  públicas;
- aplicação da migration sem criação de conta Auth, usuário local ou Admin;
- estado atual de services, repositories e orquestração registrado;
- rota `/auth/confirm`, recuperação idempotente e bootstrap registrados;
- sessão mantida após `verifyOtp` em sucesso ou falha temporária do banco;
- inconsistências de vínculo e usuário `INATIVO` registradas como falhas fechadas;
- páginas de acesso pendente, confirmação inválida e login institucional
  registradas;
- template manual **Confirm signup** registrado como pendente de configuração;
- afirmação antiga de que o cadastro pré-confirmação existia somente no Supabase
  Auth corrigida.
- formulário público em duas etapas e Server Actions registrados como
  implementados;
- token opaco AES-256-GCM de 15 minutos entre as etapas documentado;
- segredo exclusivo `AUTH_REGISTRATION_STEP_SECRET` e revalidação final
  documentados;
- ordem de resolução do IP e requisito de confiança no proxy registrados;
- página `/cadastro/verifique-seu-email` registrada;
- configuração manual de Site URL, Redirect URLs, SMTP e template **Confirm
  signup** mantida como pendência;
- fluxo continua sem criação automática de usuário local ou perfil.

## V11

- Prisma ORM 7 confirmado;
- vínculo por `app_metadata.funcionario_id` confirmado;
- migrations incrementais confirmadas;
- candidata de schema executável criada;
- `prisma.config.ts` criado;
- `prisma.test.config.ts` criado;
- driver adapter PostgreSQL configurado;
- migrations 0001 e 0002 criadas;
- importações de funcionários incluídas;
- e-mail local sincronizado incluído em `usuarios`;
- constraints e índices parciais incorporados;
- RLS habilitada sem policies amplas;
- seed TypeScript idempotente criado;
- conta Admin excluída do seed;
- migration de alertas administrativos mantida pendente, sem numeração reservada;
- constraint de sobreposição implementada com `int4range`;
- validação estática concluída com sucesso;
- nenhuma conexão externa ou migration foi executada.

## 09/10/2026 — Vigência fixa dos contratos

Configuração global e nível de alerta substituídos por limites fixos de 60/90
dias. Removidos controles, API, tabela e permissões exclusivos; preservadas as
auditorias históricas. Regras anteriores dos backlogs e modelos históricos
estão superadas por esta decisão e pela migration `0019_vigencia_fixa`.
