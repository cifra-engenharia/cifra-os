# Dashboard e layout autenticado

## Estado atual

O CIFRA OS possui um layout reutilizável para rotas privadas e um dashboard
inicial. A interface organiza a navegação autenticada, mas ainda não consulta
métricas dos módulos.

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
- menu de perfil com identificação sanitizada, tema e logout da sessão atual.

Ao acionar Sair por clique ou teclado, o menu preserva o formulário até o envio
da Server Action de logout, que encerra a sessão atual e redireciona para `/login`.

As views privadas utilizam o componente compartilhado `PageContainer`, que
centraliza o conteúdo com largura máxima de 1400 px e aplica os mesmos paddings
responsivos e espaçamento vertical. Novas views devem reutilizar esse componente
para manter o alinhamento entre títulos, filtros, tabelas e estados de
carregamento.

O layout autenticado também mantém uma única instância do `QueryClient` durante
a navegação entre as rotas privadas. A rota raiz do Dashboard pertence ao mesmo
grupo de layout de Cargos e Funcionários; por isso, alternar entre essas views
preserva consultas ainda frescas. O Dashboard permanece sem consulta remota
artificial até existirem métricas reais, mas novos dados devem usar o provider e
as query keys compartilhadas pelo padrão do projeto.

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

Os itens navegáveis neste marco são:

- Dashboard;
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
- Administração → Perfis e Permissões (`admin.perfis.visualizar`);
- Administração → Auditoria (`admin.auditoria.gerenciar`);
- Administração → Pendências Administrativas (`admin.pendencias.visualizar`);
- Administração → Configurações (`admin.configuracoes.visualizar`).

Não existem rotas vazias nem links quebrados para esses módulos. Ocultar ou
desabilitar um item visual não substitui autorização de rota e de service.

Na sidebar expandida, os módulos com subdivisões iniciam recolhidos, exceto o
módulo que contém a rota atual. A seta posicionada no extremo direito abre ou
fecha somente aquele módulo, permitindo manter vários grupos abertos ao mesmo tempo.
As subdivisões aparecem abaixo do item principal, sem linha vertical de conexão.
O módulo da rota atual é identificado por uma faixa amarela de 6 px na borda
esquerda da sidebar, sem fundo persistente no botão. O Dashboard principal usa
a mesma faixa quando está ativo. Abrir ou recolher um grupo não altera essa
identificação.

A subdivisão ativa recebe fundo amarelo suave, cantos de 8 px e uma bolinha de
8 px antes do texto. As demais reservam esse espaço para manter os rótulos
alinhados. O padrão também se aplica ao drawer móvel e aos subitens do painel
flutuante compacto; no modo compacto, a faixa continua indicando o módulo ativo.
As cores usam os tokens semânticos dos temas claro e escuro, preservando os
efeitos de hover, foco e a identificação acessível da página atual.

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
- Administração: Usuários, Perfis e Permissões, Auditoria, Pendências
  Administrativas e Configurações, conforme as permissões.

A marca e o controle não ocupam espaço dentro da sidebar. Por isso, o título
`Módulos` e os links começam no topo útil da navegação.

## Barra institucional

A barra superior global apresenta:

- botão para expandir ou recolher a sidebar no desktop;
- botão para abrir o drawer no mobile;
- logo oficial da CIFRA e título `CIFRA OS` centralizados em relação à janela.

A imagem institucional é servida por
`public/images/logo-cifra-transparent.png` e renderizada pelo componente
reutilizável `CifraLogo`. Novos usos da marca devem consumir esse componente,
evitando caminhos, dimensões e textos alternativos duplicados.

A marca permanece estável durante a animação da sidebar e não se desloca com o
conteúdo privado.

## Topbar

A topbar mostra:

- título correspondente à rota atual (`Dashboard`, `Funcionários` ou `Cargos`);
- busca apenas visual e desabilitada;
- sino de notificações com contador de novos avisos e link para `/notificacoes`;
- alinhamento horizontal com o mesmo container da área principal da rota.

Nome, tipo de acesso e identificação sanitizada permanecem no menu de perfil da
sidebar e não são repetidos na topbar. O avatar com iniciais também não aparece
na topbar.

O sino consulta somente os avisos do usuário autorizado, inclusive para Admin.
A central permite leitura e arquivamento e atualiza o contador após ações,
conforme [Notificações internas](modulos/admin/NOTIFICACOES.md).
A busca permanece desabilitada. O perfil abre um menu
acessível com as opções explícitas Claro e Escuro e a ação Sair. O avatar usa
as iniciais `AD` ou `UR`, pois a sessão não fornece foto de perfil.

## Dashboard inicial

O dashboard contém:

1. saudação institucional;
2. quatro cards de resumo;
3. painel de visão geral;
4. status dos módulos;
5. atividades recentes;
6. atalhos rápidos.

Como os módulos operacionais ainda não fornecem dados, os valores usam `—`, os
painéis apresentam estados vazios e os atalhos permanecem desabilitados. Não há
números, gráficos ou atividades fictícias, nem consultas adicionais ao banco.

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

Busca e métricas reais somente serão ativadas quando seus requisitos
e fontes de dados estiverem aprovados.
