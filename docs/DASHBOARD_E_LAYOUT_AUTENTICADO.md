# Layout autenticado e Dashboard Administrativo

## Estado atual

O CIFRA OS usa um layout compartilhado nas rotas privadas. Após o login, a
página inicial (`/`) é o **Mapa de usuários** em Leaflet, exibindo os usuários
regulares ativos de todos os estados (com presença online/offline, localização
atual ou última localização registrada, barra de pesquisa e listagem com zoom
sob clique). O catálogo de **Portais** permanece disponível na navegação
principal em `/portais`.

O modo claro permanece como padrão e a pessoa pode alternar explicitamente
entre Claro e Escuro pelo menu de perfil na sidebar. A escolha fica persistida
somente no navegador, é aplicada antes da hidratação da página e não acompanha
automaticamente a preferência do sistema operacional.

Trocas explícitas de tema revelam a interface com uma onda curva de 650 ms,
do canto inferior esquerdo ao superior direito, no mesmo sentido para Claro e
Escuro. O menu fecha e devolve o foco antes da captura. A região revelada permanece
no novo tema. O efeito acompanha as dimensões da janela, inclusive no mobile e
na sidebar compacta, sem deslocar conteúdo ou rolagem.

A animação utiliza View Transitions quando disponível. Movimento reduzido e
navegadores sem suporte recebem troca imediata. Inicialização e sincronização
entre abas não animam. Uma nova escolha interrompe o efeito e aplica o último
tema imediatamente; falhas, redimensionamento e ocultação da página encerram o
efeito com o tema solicitado.

A composição utiliza tokens semânticos compartilhados, que preservam o mesmo
papel visual nos dois temas:

- barra institucional e sidebar em superfície elevada;
- topbar integrada à superfície do conteúdo;
- fundo geral neutro;
- amarelo claro como destaque moderado, alinhado à identidade visual da CIFRA;
- bordas, sombras e cantos arredondados discretos;
- cards no padrão aberto do shadcn/ui;
- drawer móvel adaptado do componente aberto do GodUI;
- uma única família de ícones.

Os tokens cobrem fundo, texto, superfícies, bordas, foco, estados desabilitados
e feedbacks semânticos. Componentes e módulos devem consumir esses papéis em
vez de cores estruturais literais, garantindo contraste e consistência entre
os temas.

## Estrutura privada

O layout contém:

- barra institucional global;
- sidebar de navegação;
- topbar;
- coluna de conteúdo com rolagem independente e topbar fixa no topo;
- menu de perfil com nome exibido (ou tipo de acesso), avatar circular (foto
  do RH quando autorizada ou iniciais de fallback), identificação sanitizada,
  modal de edição de perfil para contas regulares, tema e logout da sessão atual.

Ao acionar Sair por clique ou teclado, o menu preserva o formulário até o envio
da Server Action de logout, que encerra a sessão atual e redireciona para `/login`.

As views privadas utilizam o componente compartilhado `PageContainer`, que
centraliza o conteúdo com largura máxima de 1400 px e aplica os mesmos paddings
responsivos e espaçamento vertical. Novas views devem reutilizar esse componente
para manter o alinhamento entre títulos, filtros, tabelas e estados de
carregamento.

O layout autenticado mantém uma única instância do `QueryClient` durante a
navegação entre as rotas privadas, como Portais, Cargos e Funcionários. Alternar
entre essas telas preserva consultas ainda frescas.

No desktop, uma barra institucional de 48 px ocupa toda a largura da janela. O
controle da sidebar fica à esquerda e a marca `CIFRA OS` permanece centralizada,
independentemente da largura da navegação. A sidebar começa abaixo dessa barra e
alterna entre os estados expandido e compacto. No estado compacto, permanece
visível com 96 px de largura e conserva os ícones dos módulos. No mobile, o
controle é substituído pelo botão do drawer na mesma barra institucional.

A identificação exibida preserva somente a primeira letra do e-mail e o domínio,
por exemplo:

```text
d***@cifraengenharia.com.br
```

O Admin aparece como `Administrador` e não depende de funcionário ou perfil. A
interface recebe somente a apresentação já autorizada; autenticação e autorização
continuam no helper servidor, que valida `getClaims()`, usuário local, status e
tipo.

## Navegação

O login autorizado, a entrada em `/` e o link da marca levam diretamente à tela
inicial do **Mapa de usuários** (`/`). O menu **Portais** (`/portais`) continua
disponível para todos os usuários autenticados (o Admin escolhe o estado e as
contas regulares seguem para o estado de lotação). Quando **Portais básicos** é
o único perfil ativo de uma conta regular e está sem permissões de módulos, a
navegação principal oferece **Início**, **Calendário**, **Portais** e **Endereços** na sidebar expandida,
compacta e no menu móvel. A visibilidade de cada portal continua vinculada aos
perfis e locais cadastrados.

Os itens navegáveis neste marco são:

- Início (`/`);
- Portais;
- RH/DP → Funcionários;
- RH/DP → Cargos.

RH/DP aparece somente quando há permissão para visualizar Funcionários
(`rh.funcionarios.visualizar`) ou Cargos (`rh.cargos.visualizar`). Cada item é
exibido conforme sua permissão. Usuários com apenas perfis de Licitações não
veem RH/DP; quem possui permissões dos dois módulos vê ambos. O Admin mantém
acesso total. A regra vale na sidebar expandida, compacta e no menu móvel.

Licitações aparece somente quando o usuário possuir acesso a pelo menos uma
das áreas do módulo. As entradas são exibidas individualmente conforme as
permissões efetivas:

- Licitações → Contratos (`licitacoes.contratos.visualizar`);
- Licitações → Clientes (`licitacoes.clientes.visualizar`);
- Licitações → Auditoria (`auditoria.visualizar_licitacoes`).

Administração aparece quando o usuário possuir
`admin.dashboard.visualizar`. Como os demais grupos com subdivisões, seu botão
abre ou fecha exclusivamente o submenu. `Dashboard` é a primeira entrada e
navega para o Dashboard Administrativo. Cada subdivisão depende de sua própria
permissão:

- Administração → Dashboard (`admin.dashboard.visualizar`);
- Administração → Usuários (`admin.usuarios.visualizar`);
- Administração → Auditoria (`admin.auditoria.gerenciar`);
- Administração → Pendências Administrativas (`admin.pendencias.visualizar`);
- Administração → Configurações (`admin.configuracoes.visualizar`).

O menu **Portais** leva ao catálogo do usuário autenticado. O grupo **GTI**
mostra **Gestão de portais** para consulta, edição ou concessão de acesso.
**Perfis e Permissões** leva, pela primeira capacidade disponível, ao cadastro
de perfis, ao seletor de acessos por perfil ou à seleção de usuário para
atribuição. O menu também oferece **Atribuir perfis** a quem pode consultar e
atribuir perfis. As permissões de cada entrada estão no
[contrato de perfis e permissões](modulos/admin/PERFIS.md).

Não existem rotas vazias nem links quebrados para esses módulos. Ocultar ou
desabilitar um item visual não substitui autorização de rota e de service.

Na sidebar expandida, os módulos com subdivisões iniciam recolhidos, exceto o
módulo que contém a rota atual. A seta posicionada no extremo direito abre ou
fecha somente aquele módulo, permitindo manter vários grupos abertos ao mesmo tempo.
As subdivisões aparecem abaixo do item principal.
Na sidebar expandida e no menu móvel, elas abrem e fecham com uma transição
breve que respeita a preferência por movimento reduzido.
Na sidebar expandida e no menu móvel, **Acesso direto** reúne Início, Calendário,
Portais e Endereços. **Módulos** aparece apenas quando há grupos disponíveis.
A navegação e o menu do perfil mantêm os emojis decorativos.
Os leitores de tela anunciam o nome do controle sem ler o emoji.
Os rótulos continuam disponíveis mesmo com a barra recolhida.
No computador, a largura e a posição dos ícones mudam juntas em 360 ms.
Os textos desaparecem antes de faltar espaço e reaparecem durante a expansão.
A preferência por movimento reduzido desativa essa animação.

O grupo aberto recebe fundo neutro. Linhas conectam as subdivisões e um ponto
amarelo marca a página atual, que também recebe fundo amarelo suave. O mesmo
fundo identifica o acesso direto ativo ou o módulo atual quando recolhido.
Na sidebar compacta, o destaque permanece no ícone do módulo e o painel
flutuante conserva o indicador junto ao rótulo da página ativa.

Na sidebar compacta, itens diretos apresentam tooltip ao receber hover ou foco.
Ao clicar em um módulo com subdivisões, o sistema abre um único painel flutuante
à direita da sidebar, com o topo alinhado ao item acionado. Um segundo clique no
mesmo módulo fecha o painel; outro módulo substitui o conteúdo aberto. O painel
também fecha ao selecionar um subitem, clicar fora, mover o foco para fora ou
pressionar `Escape`. O painel mostra somente o módulo acionado e suas próprias
subdivisões, sem repetir as demais opções principais. `Funcionários`, `Cargos`
e as opções autorizadas de Licitações e Administração navegam para suas rotas
privadas. As subdivisões são:

- Licitações: Contratos, Clientes e Auditoria, conforme as permissões;
- RH/DP: Funcionários e Cargos;
- Administração: Usuários, Auditoria, Pendências Administrativas e Configurações,
  conforme as permissões;
- GTI: Gestão de portais, Perfis e Permissões e Atribuir perfis, conforme as
  permissões.

A marca e o controle não ocupam espaço dentro da sidebar. Por isso, o título
`Acesso direto` e os links começam no topo útil da navegação.

## Barra institucional

A barra superior global apresenta:

- botão para expandir ou recolher a sidebar no desktop;
- botão para abrir o drawer no mobile;
- logo oficial da CIFRA e título `CIFRA OS` centralizados em relação à janela;
- busca global e sino de notificações com link para `/notificacoes`.

A imagem institucional é servida por
`public/images/logo-cifra-transparent.png` e renderizada pelo componente
reutilizável `CifraLogo`. Novos usos da marca devem consumir esse componente,
evitando caminhos, dimensões e textos alternativos duplicados.

A marca permanece estável durante a animação da sidebar e não se desloca com o
conteúdo privado.

## Topbar

A topbar mostra:

- título correspondente à rota atual (`Portais`, `Funcionários` ou `Cargos`);
- alinhamento horizontal com o mesmo container da área principal da rota.

Nome, tipo de acesso e identificação sanitizada permanecem no menu de perfil da
sidebar e não são repetidos na topbar. O avatar com iniciais também não aparece
na topbar.

O sino consulta somente os avisos do usuário autorizado, inclusive para Admin.
A central permite leitura e arquivamento e atualiza o contador após ações,
conforme [Notificações internas](modulos/admin/NOTIFICACOES.md).
O perfil abre um menu acessível com a opção **Editar perfil** (exclusiva para
contas regulares), as opções explícitas Claro e Escuro e a ação Sair. A ação **Salvar perfil** grava nome, telefone funcional e a opção “Exibir minha foto do RH”. A foto depende do vínculo atual, da preferência salva e da disponibilidade da [origem configurada](AMBIENTES.md#origem-de-fotos-do-rh). Sem imagem, o avatar mostra iniciais. O e-mail é somente leitura.

**Alterar senha** exige a senha atual e uma nova senha válida. É uma operação separada, bloqueada durante a incorporação, que preserva edições pessoais ainda não salvas. **Consultar última troca** recupera o resultado após perda da resposta. Veja a [operação de senha](modulos/admin/OPERACOES_CRITICAS.md#troca-de-senha-do-próprio-perfil).

## Busca global

**Buscar no sistema** abre um diálogo na barra superior. Use também `Ctrl+K`
ou `⌘+K` no Mac. A partir de dois caracteres, o diálogo mostra até cinco
resultados em cada grupo. Use as setas e Enter para escolher, ou Escape para
fechar e voltar ao botão de busca.

- **Páginas** usa os títulos e módulos visíveis no menu.
- **Portais** busca por nome e abre o detalhe no catálogo, com estado e área
  no resultado. Contas com apenas Portais básicos podem abrir diretamente os
  portais ativos liberados ao perfil na própria lotação.
- **Contratos** busca por código, nome fantasia ou identificação formal e
  abre o detalhe. O servidor exige a permissão de visualização e consulta
  somente os campos necessários para o resultado.

A busca ignora diferenças entre maiúsculas e minúsculas e preserva os acentos.
O termo vai no corpo de `POST /api/busca`, limitado a 100 caracteres. O servidor
resolve o acesso da sessão efetiva, inclusive durante a incorporação, e responde
sem cache compartilhado. A interface aguarda uma pausa na digitação e descarta
respostas de consultas anteriores.

## Dashboard Administrativo — DAN-63

A entrada `/administracao` consulta indicadores reais ao carregar ou recarregar.
O painel não faz polling nem atualizações em tempo real e não oferece seletor de
período ou indicador de último login nesta entrega.

| Bloco | Fonte e fórmula | Permissão adicional |
| --- | --- | --- |
| Usuários | Todas as contas locais, incluindo Admin, agrupadas pelo status cadastral | `admin.usuarios.visualizar` |
| Pendências em aberto | `ABERTA` + `EM_ANALISE`, de todos os módulos da central; críticas são o subconjunto `CRITICA` | `admin.pendencias.visualizar` |
| Eventos de auditoria | Registros `ADMIN` na janela móvel de 168 horas | `admin.auditoria.gerenciar` |
| Eventos de alta criticidade | Subconjunto `ALTA` dos eventos acima; não representa incidentes confirmados | `admin.auditoria.gerenciar` |

Página e serviço exigem `admin.dashboard.visualizar`. Cada fonte é autorizada
no servidor, antes da consulta, preservando a exceção do Admin ativo. Fonte sem
permissão não é consultada nem retornada. Acesso apenas ao dashboard apresenta
mensagem sem indicadores. Atalhos também exigem acesso ao destino; criação exige
adicionalmente `admin.usuarios.criar` e abre o formulário existente em
`/administracao/usuarios?acao=criar`, sem executar criação automaticamente.

O relógio do servidor define uma única janela `[início, fim)`, com início inclusivo
e fim exclusivo. A interface mostra a atualização no fuso `America/Sao_Paulo`.
Uma transação Prisma `RepeatableRead` reúne agregações e listas da mesma leitura.
Contagens de auditoria refletem os registros ainda armazenados após a retenção.

Cada lista contém no máximo cinco itens: usuários `AGUARDANDO_ACESSO` por
`createdAt`/ID crescentes, pendências críticas não encerradas e eventos `ALTA`
por `createdAt`/ID decrescentes. Para pendências, a ordenação usa a criação do
atendimento, não a última recorrência. Os links levam às telas completas;
a auditoria de alta criticidade abre com esse filtro, sem restringir o histórico
à janela do dashboard, pois a tela completa usa filtros por dias de calendário.

Somente campos necessários são selecionados. Eventos passam pelo sanitizador
de resumo existente, sem retornar payloads anteriores/novos ou texto livre do
log. Pendências usam a descrição sanitizada pelo produtor conforme seu contrato.
Não há nova API pública, alteração de schema ou concessão de permissões.

Ausência de registros apresenta zero e mensagens de lista vazia. Falha de leitura
apresenta erro genérico com recarga, sem expor erro técnico ou simular zeros.
Os logs usam correlação administrativa sanitizada. O layout reutiliza componentes
e tokens do sistema, mantém ordem de teclado e adapta as colunas ao espaço disponível.

### Visão executiva

O resumo começa pelas pendências em aberto e destaca quantas são críticas.
Agrupa os totais de usuários por situação e os eventos de alta criticidade
com o total de auditoria dos últimos sete dias. Cada fonte exige a permissão
correspondente. Os atalhos permanecem no cabeçalho.

As pendências críticas vêm antes das listas de acessos e de atividade, seguidas
pelos gráficos. Quando não há cadastros aguardando acesso ou registros de
auditoria, os respectivos atalhos ficam no resumo.
A rosca divide cada status pelo total de usuários. A barra divide `ALTA` e
`total - ALTA` pelo total de eventos ADMIN da mesma janela. Não são séries
históricas, metas ou novos indicadores. Com total zero, o resumo informa a
ausência de registros e o gráfico dessa fonte fica oculto.

Gráficos usam SVG/CSS no componente de servidor, sem dependências adicionais.
Legendas numéricas e nomes acessíveis acompanham as cores; cada gráfico é
omitido quando sua fonte não está autorizada. Cores vêm dos tokens existentes,
incluindo tema escuro. Grades ajustam as colunas ao espaço disponível sem mudar
a ordem de navegação por teclado.

O controle de recarga mostra somente o ícone, com nome acessível e tooltip
“Recarregar dashboard” no hover/foco, dispensável por Escape. Reutiliza o
componente compartilhado de tooltip sobre Base UI já instalado; mantém o envio
GET existente. Ajuste conferido no dev e coberto por RED/GREEN (8 testes visuais
aprovados), lint dirigido e typecheck. O build citado abaixo antecede esse ajuste
pontual; não foi reexecutado para a troca do controle.

Validação da revisão visual: baseline de 4 testes passou; RED de 2 cenários pela
ausência dos gráficos e estados vazios; GREEN de 26 testes em 4 arquivos
(`npm run test -- src/modules/admin/dashboard
src/modules/admin/usuarios/components/criar-usuario-dialog.test.tsx
--maxWorkers=1 --pool=threads`). Asserções anteriores passaram a consultar os
valores por região, pois os totais aparecem também nas legendas. Lint apontou
acumulador no render da rosca; substituído por cálculo puro e reexecutado com
sucesso. `npm run typecheck` passou. Quatro integrações de dashboard passaram
no Docker/test (`npm run test:integration -- tests/integration/admin/dashboard.test.ts`).
Revisão independente dos dois arquivos visuais sem defeitos confirmados.

Conferência autenticada Docker/dev: claro e escuro, recarga, foco Tab para criar
usuário e gráficos/legendas em 390 × 844. Largura e scrollWidth do documento:
390 px; main: 375 px, sem overflow horizontal. Preferência clara e viewport
original restaurados. Os dados conferidos continuam 6 usuários, 3 pendências,
37 eventos e 20 de alta criticidade. `npm run build:dev` passou após a revisão
visual (51 páginas, `/administracao` dinâmica), incluindo TypeScript. Formatação
dos arquivos visuais e `git diff --check` passaram. Servidor dev pausado durante
o build e reiniciado depois. Plano temporário removido após a validação.

### Evidências locais da DAN-63 — 12/11/2026

Antes do ajuste final de identificação dos logs, passaram 137 testes unitários
relacionados, 13 integrações no Docker/test, lint, typecheck e build:dev. O TDD
registrou falhas iniciais por ausência das unidades e pela criação não abrir a
partir do atalho, seguidas de resultados positivos. As integrações novas usam
rollback ou somente leitura e não dependem de banco vazio.

O ajuste final acrescentou `dashboard.read` à lista de operações do logger, sem
ampliar os campos registrados. RED: o teste recebeu `unknown`; GREEN: 30 testes
de dashboard/logging passaram (`npm run test -- src/modules/admin/logging.test.ts
src/modules/admin/dashboard --maxWorkers=1 --pool=threads`). A primeira tentativa
com forks falhou antes dos testes por timeout de inicialização do worker;
a execução com um worker threads completou. Revisão independente do diff e
reavaliação desse ajuste não encontraram defeitos confirmados. A auditoria do
histórico real permanece posterior aos commits autorizados.
Lint dirigido dos dois arquivos de logging e `npm run typecheck` passaram após
o ajuste. O build completo citado acima antecede essa inclusão na lista do logger.
Plano temporário da DAN-63 removido após as validações, conforme seu ciclo de vida.

Commits autorizados pelo usuário: consulta/regras (service e
repository, críticos para autorização e consistência); interface/atalhos e
identificação do log; testes/documentação. Interface e testes locais aprovados,
incluindo recarga por ícone/tooltip. Push, PR, merge e deploy não estão autorizados.

Na conferência autenticada em Docker/dev, os indicadores exibiram 6 usuários
(5 ativos, 1 inativo, nenhum aguardando), 3 pendências abertas (1 crítica),
37 eventos ADMIN na janela e 20 de alta criticidade. Consulta SQL somente leitura
confirmou esses totais. A recarga atualizou o horário sem alterar os dados.
O formulário de criação abriu, foi cancelado e abriu novamente após retornar ao
dashboard, sem criar usuários. O foco por Tab passou de recarga para o atalho.
Temas claro/escuro conferidos no desktop; em 390 × 844, cards/listas legíveis,
documento com largura e scrollWidth de 390 px, sem overflow horizontal. Tema
claro e tamanho original do navegador restaurados após os testes.

O primeiro carregamento após alternar build/dev teve falha no chunk HMR de
desenvolvimento; uma recarga carregou a tela e as navegações seguintes funcionaram.
Isso não comprova comportamento em produção, que não foi acessada nesta tarefa.
Permissões parciais/negadas e falha de dados foram cobertas em testes automatizados;
a conferência visual autenticada utilizou somente o Admin local.

## Responsividade

No desktop:

- a barra institucional ocupa toda a largura acima da interface privada;
- a sidebar permanece à esquerda, abaixo da barra institucional;
- a sidebar alterna entre 288 px no estado expandido e 96 px no estado compacto;
- o estado compacto mantém os ícones, tooltips e painéis laterais dos módulos;
- os links ocupam o topo útil da sidebar, sem cabeçalho institucional interno;
- a lista de módulos possui rolagem vertical própria quando necessário, com o
  scrollbar oculto sem desabilitar mouse, touchpad, teclado ou toque;
- o acionador do menu de perfil permanece fixo no rodapé da sidebar, fora da
  área rolável e acima do conteúdo de navegação;
- a topbar permanece no topo da região privada;
- topbar e main compartilham o mesmo contêiner de rolagem, preservando largura e
  alinhamento idênticos mesmo com scrollbar;
- a topbar permanece fixa no topo enquanto o conteúdo rola;
- o grid se adapta à largura disponível.

No mobile:

- a barra institucional mantém a marca centralizada e o botão do drawer à esquerda;
- a sidebar é substituída por drawer lateral;
- o drawer possui botão de abertura, fechamento e overlay;
- a navegação do drawer também rola sem exibir o scrollbar, preservando o
  acionador do menu de perfil no rodapé;
- os cards são empilhados;
- não existe overflow horizontal.

## Feedback transitório

Resultados transitórios de ações autenticadas, como criar, editar, inativar e
reativar registros, usam o componente global de toast baseado em Base UI. O
feedback possui variantes semânticas de sucesso, erro, aviso e informação,
fechamento automático e controle explícito para fechar.

O toast não oferece ação de desfazer (`Undo`/`Desfazer`). Validações associadas
a campos e falhas persistentes de carregamento continuam apresentadas no
contexto do formulário ou da página, onde podem ser consultadas enquanto o
usuário corrige o problema.

## Próximos passos por módulo

### Administração

- gestão de usuários;
- perfis e permissões;
- ativação dos atalhos correspondentes.

### RH/DP

- evolução do cadastro de cargos e reforço futuro da unicidade no banco;
- cadastro e importação de funcionários;
- indicadores próprios do módulo.

### Licitações

- configuração e indicadores de vigência.

Métricas reais dependem da aprovação dos requisitos e das fontes de dados.
