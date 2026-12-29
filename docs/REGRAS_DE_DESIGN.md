# Regras de design

## 1. Componentes shadcn

Interfaces novas ou alteradas devem usar os componentes shadcn compartilhados
em `src/components/ui`. Reutilize os componentes existentes; quando faltar um,
adicione a implementação compartilhada seguindo o padrão shadcn e os tokens
do sistema, sem duplicar controles nas páginas.

Use `Select` para seleção, `Combobox` quando houver busca e `Checkbox` para
confirmações. Preserve rótulos acessíveis, navegação por teclado e foco visível.
Use as cores semânticas de `src/app/globals.css`, com suporte aos temas claro
e escuro. Status devem ter texto, mesmo quando acompanhados de cor ou ícone.

Na navegação principal e no menu do perfil, preserve os emojis decorativos
com `aria-hidden="true"` e mantenha o nome acessível no link ou botão.

### Busca e filtros de listagens

Contratos, Clientes, Funcionários e Perfis usam `ListFilters` de
`src/components/ui/list-filters.tsx`. A primeira opção de cada critério representa
a consulta sem aquela restrição. A grade considera a largura do painel. Abaixo
de 768 px, a busca fica ao lado de **Filtros** e os critérios abrem no painel
lateral. **Aplicar** confirma a busca e os critérios na primeira página.
**Cancelar** ou fechar descarta as alterações do painel. Para retirar um critério,
use o botão com o valor aplicado. **Limpar filtros** remove também a busca.

Cada página mantém sua própria consulta. Perfis usa o estado local e limita a
busca a 100 caracteres. As outras três usam a URL e aceitam até 200 caracteres.

No Início, a busca e os filtros de presença ficam visíveis acima do mapa e
atualizam a lista imediatamente. Em telas estreitas, o mapa vem antes dos
cartões. Aplique ajustes de contraste apenas à camada de ruas, preservando
as cores dos marcadores, os controles e os créditos do provedor.

Na grade do Calendário, reserve uma linha para o horário e até duas para
o assunto. Exiba aniversários depois dos compromissos, com ponto colorido,
nome e identificação acessível. Na lista, mantenha a data em uma coluna
estável e separe Hoje dos próximos dias no mês atual.

No painel administrativo, exiba os totais autorizados em um resumo e coloque
as pendências críticas antes dos gráficos. Omita o gráfico quando o total
for zero. Em Notificações, agrupe título, criticidade, horário e situação.
Exiba a paginação apenas quando houver mais de uma página.

### Ações por linha

Use `TableRowActions` de `src/components/ui/table-row-actions.tsx` nas tabelas
com várias ações e nos cartões equivalentes. Considere apenas as ações permitidas
para aquela pessoa e aquele registro. Com uma ou duas ações, mantenha os atalhos
visíveis. A partir de três, deixe a principal à direita da linha, ao lado do
botão de três pontos **Mais ações**. Prefira a consulta do registro como principal.

Identifique o registro no nome acessível do botão. Coloque ações como **Desligar**
e **Inativar** no fim do menu, separadas e com a cor de risco. Preserve as
confirmações existentes. Ao fechar o menu com Esc ou sair de uma janela aberta
por ele, devolva o foco ao botão da linha.

### Carregamento de informações

Use `LoadingIndicator` de `src/components/ui/loading-indicator.tsx` nas áreas
de dados e `QueryPageLoading` nas páginas. A logo oficial da CIFRA
(`public/images/cifra-oficial.svg`) fica centralizada, com margem de 13%,
enquanto a luz percorre uma órbita de 44 px em 1,4 s. Com movimento reduzido,
o indicador é estático. Informe a operação em `label`. Na busca global, use
`hideLabel` para manter o texto disponível aos leitores de tela.

Em botões com texto, `LoadingLabel` inclui a órbita de 18 px. Se o controle
já fornece o nome acessível, use `LoadingOrbit` com `compact` no lugar do
ícone. Evite duplicar indicadores da mesma operação ou ocultar dados durante
atualizações automáticas. Mostre o resultado ou erro assim que chegar.

## 2. Cursor dos botões

Botões habilitados devem usar `cursor-pointer`. Botões desabilitados devem
usar `disabled:cursor-not-allowed` (ou o estado equivalente do componente),
com indicação visual e bloqueio efetivo da ação. O componente compartilhado
`Button` aplica esse comportamento por padrão.
