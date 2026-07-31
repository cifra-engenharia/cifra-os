# Dashboard e layout autenticado

## Estado atual

O CIFRA OS possui um layout reutilizável para rotas privadas e um dashboard
inicial. A interface organiza a navegação autenticada, mas ainda não consulta
métricas dos módulos.

O modo claro permanece como padrão. A composição utiliza:

- sidebar branca;
- topbar com a mesma superfície cinza-clara do conteúdo;
- fundo geral cinza-claro;
- verde como destaque moderado;
- bordas, sombras e cantos arredondados discretos;
- cards no padrão aberto do shadcn/ui;
- drawer móvel adaptado do componente aberto do GodUI;
- uma única família de ícones.

## Estrutura privada

O layout contém:

- sidebar de navegação;
- topbar;
- área principal com rolagem independente;
- identificação sanitizada do usuário;
- ação de logout da sessão atual.

No desktop, o controle fica no cabeçalho da sidebar, ao lado da marca `CIFRA OS`,
e alterna a navegação entre os estados expandido e compacto. No estado compacto,
a sidebar permanece visível com 96 px de largura e conserva os ícones dos módulos.
No mobile, esse controle é substituído pelo botão do drawer.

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

O item `Dashboard` é o único ativo e navegável neste marco. Os itens abaixo são
visíveis, desabilitados e identificados como `Em breve`:

- Licitações;
- RH/DP;
- Administração.

Não existem rotas vazias nem links quebrados para esses módulos. Ocultar ou
desabilitar um item visual não substitui autorização de rota e de service.

Na sidebar compacta, itens diretos apresentam tooltip ao receber hover ou foco.
Módulos que possuem subdivisões apresentam um painel lateral contextual com seus
itens. O painel mostra somente o módulo apontado e suas próprias subdivisões,
sem repetir as demais opções principais. Todos os subitens continuam
desabilitados e identificados como `Em breve`. As subdivisões iniciais são:

- Licitações: Contratos e Clientes;
- RH/DP: Funcionários e Cargos;
- Administração: Usuários, Perfis e Permissões.

## Topbar

A topbar mostra:

- título `Dashboard`;
- busca apenas visual e desabilitada;
- notificação apenas visual e desabilitada;
- avatar com iniciais do tipo de acesso, preparado para futura foto de perfil.

Nome, tipo de acesso e identificação sanitizada permanecem na área de usuário da
sidebar e não são repetidos na topbar.

Busca, notificações e menu de perfil ainda não possuem comportamento.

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

- a sidebar permanece fixa à esquerda;
- a sidebar alterna entre 288 px no estado expandido e 96 px no estado compacto;
- o estado compacto mantém os ícones, tooltips e painéis laterais dos módulos;
- símbolo, título institucional e controle de expansão usam transição coordenada;
- a topbar permanece no topo da região privada;
- somente a área principal possui rolagem vertical;
- o grid se adapta à largura disponível.

No mobile:

- a sidebar é substituída por drawer lateral;
- o drawer possui botão de abertura, fechamento e overlay;
- os cards são empilhados;
- não existe overflow horizontal.

## Próximos passos por módulo

### Administração

- gestão de usuários;
- perfis e permissões;
- ativação dos atalhos correspondentes.

### RH/DP

- cadastro e importação de funcionários;
- indicadores próprios do módulo.

### Licitações

- clientes;
- contratos;
- configuração e indicadores de vigência.

Busca, notificações e métricas reais somente serão ativadas quando seus requisitos
e fontes de dados estiverem aprovados.
