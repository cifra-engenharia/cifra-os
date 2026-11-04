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

## 2. Cursor dos botões

Botões habilitados devem usar `cursor-pointer`. Botões desabilitados devem
usar `disabled:cursor-not-allowed` (ou o estado equivalente do componente),
com indicação visual e bloqueio efetivo da ação. O componente compartilhado
`Button` aplica esse comportamento por padrão.
