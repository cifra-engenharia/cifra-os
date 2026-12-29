# Interface e fluxos - Licitações

## Objetivo

Este documento define a experiência de interface e os fluxos operacionais do módulo de Licitações.

As regras de negócio permanecem definidas em:

- `REGRAS_DE_NEGOCIO.md`;
- `MODELO_DE_DADOS.md`;
- `API_E_FLUXOS.md`;
- `PERMISSOES.md`.

Este documento não redefine regras de domínio.

A interface deve refletir as permissões efetivas do usuário e nunca substituir controles de autorização do backend.

---

## 1. Estrutura de navegação

Não existe uma página inicial clicável denominada `Licitações`.

Os acessos do módulo aparecem diretamente na sidebar, conforme as permissões do usuário.

Itens previstos:

```text
Contratos
Clientes
Auditoria
```

### 1.1 Contratos

Exibir quando o usuário possuir permissão para consultar Contratos.

### 1.2 Clientes

Exibir quando o usuário possuir permissão para consultar Clientes.

### 1.3 Auditoria

Exibir somente quando o usuário possuir:

```text
auditoria.visualizar_licitacoes
```

Um usuário que possua somente a permissão de Auditoria pode visualizar `Auditoria` sem receber acesso a `Contratos` ou `Clientes`.

---

## 2. Contratos

Contratos é a principal superfície operacional do módulo.

A experiência é composta por:

```text
Listagem
Detalhes
Cadastro
Edição
Inativação
Reativação
```

---

## 3. Listagem de Contratos

### 3.1 Cabeçalho

A tela deve apresentar:

- título `Contratos`;
- ação `Exportar CSV`, somente para quem também possui
  `licitacoes.contratos.visualizar_valores`;
- ação `Novo contrato`, quando autorizada.

Exemplo conceitual:

```text
Contratos

[Novo contrato]
```

`Exportar CSV` baixa todos os Contratos compatíveis com os filtros atuais, sem
se limitar à página visível. Durante a geração, a ação fica desabilitada. Se o
conjunto ultrapassar 10.000 registros, a interface deve orientar o usuário a
refinar os filtros.

---

## 4. Busca e filtros de Contratos

### 4.1 Busca textual

Disponibilizar busca por:

- código;
- nome fantasia;
- identificação formal do contrato.

Placeholder sugerido:

```text
Buscar por código, nome fantasia ou contrato...
```

No celular, abra **Filtros** para definir os critérios e confirme em **Aplicar**.
A exportação fica ao lado do total quando autorizada. O CSV considera a consulta
aplicada em todas as páginas. Alterações ainda em edição ficam de fora.

### 4.2 Filtros principais

Disponibilizar diretamente:

- Status do registro;
- Situação;
- Cliente;
- Gestor.

#### Status do registro

```text
Ativos
Inativos
Todos
```

#### Situação

Respeitar os valores definidos pelo domínio:

```text
ATIVO
SUSPENSO
ENCERRADO
RESCINDIDO
```

### 4.3 Filtros adicionais

Disponibilizar através de `Mais filtros`:

- Estado;
- Diretor;
- Status de vigência;
- Semáforo.

Não adicionar filtros financeiros ou outros filtros avançados sem necessidade operacional aprovada.

---

## 5. Tabela de Contratos

A tabela deve priorizar leitura operacional rápida.

Ordem das colunas:

```text
Código
Nome fantasia
Objeto
Cliente
Estado
Gestor
Situação
Vigência
Valor contratual
Ações
```

### 5.1 Código

Exibir o código do contrato.

O código continua sendo uma identificação própria do registro e não é substituído pelo nome fantasia.

### 5.2 Nome fantasia

`nomeFantasia` representa o nome operacional e amigável do contrato.

Deve ser utilizado como rótulo principal do contrato nas referências operacionais do sistema.

### 5.3 Contrato

Exibir a identificação formal/oficial do contrato.

O campo permanece disponível mesmo quando `nomeFantasia` é utilizado como rótulo principal.

### 5.4 Vigência

A coluna de vigência deve consolidar, quando disponíveis:

- status de vigência;
- semáforo.

Esses valores são derivados pelo domínio e não devem ser recalculados de forma independente pelo frontend.

Exemplo conceitual:

```text
A VENCER
●
```

A representação visual do semáforo deve utilizar a classificação retornada pelo domínio.

`NAO_INICIADO` e `VENCIDO` não recebem semáforo. Os dois estados devem utilizar
apresentação neutra; `VENCIDO` deve ser apresentado em cinza, preservando as
cores do semáforo para Contratos em andamento que ainda podem exigir atenção.

### 5.5 Valor contratual

O comportamento depende da permissão:

```text
licitacoes.contratos.visualizar_valores
```

#### Com permissão

Exibir normalmente o valor.

#### Sem permissão

Manter a coluna visível, mas mascarar o conteúdo.

Exemplo:

```text
R$ ••••••••
```

Ao posicionar o ponteiro sobre a informação mascarada, mostrar tooltip:

```text
Você não possui permissão para visualizar valores contratuais.
```

A máscara é somente comportamento visual.

O backend não deve fornecer o valor real a usuários sem autorização de visualização.

---

## 6. Interação com a tabela

A linha inteira do contrato pode ser utilizada para abrir a página de detalhes.

O menu de ações permanece disponível através da ação contextual `...`.

O menu não deve conter ações que o usuário não possui autorização para executar.

---

## 7. Ações de Contratos

### 7.1 Contrato ativo

Ações possíveis, conforme permissões:

```text
Visualizar
Editar
Inativar
```

### 7.2 Contrato inativo

Ações possíveis, conforme permissões:

```text
Visualizar
Reativar
```

Não oferecer edição comum de contrato inativo quando a mudança fizer parte do fluxo específico de reativação.

---

## 8. Página de detalhes do Contrato

A visualização de um contrato deve ocorrer em página própria.

Não utilizar modal ou drawer como visualização principal do contrato.

### 8.1 Navegação

No topo da página deve existir uma ação clara para retornar à listagem.

Exemplo:

```text
← Contratos
```

### 8.2 Cabeçalho

O cabeçalho deve destacar:

```text
Nome fantasia
Objeto
```

Exemplo conceitual:

```text
← Contratos

COMPESA - DRI
CT.PS.25.4.0123
```

As ações autorizadas podem aparecer no lado oposto do cabeçalho.

Exemplo:

```text
[Editar] [...]
```

### 8.3 Organização das informações

Organizar os dados em seções equivalentes às utilizadas no formulário:

- Identificação;
- Responsáveis;
- Prazos e vigência;
- Informações financeiras;
- Garantias;
- Outras informações.

Essa correspondência deve tornar visualização e edição previsíveis para o usuário.

---

## 9. Cadastro de Contrato

O cadastro deve ocorrer em página própria.

Não utilizar wizard por etapas como padrão.

O formulário deve ser uma única página organizada em seções.

Criação e edição reutilizam o mesmo formulário-base. Todos os preenchimentos
são opcionais, sem asteriscos nem legenda de obrigatoriedade. Situação inicia
em Ativo. Seleções opcionais permitem escolher “Não informado” para limpar.
Datas usam DatePicker compartilhado; execução ocupa a primeira linha (início e
encerramento) e vigência a segunda, em duas colunas. No celular, os pares são
empilhados na mesma ordem.

O formulário não cria uma área própria de rolagem vertical: a rolagem permanece
na área de conteúdo do layout autenticado. Em viewports reduzidos, campos,
seções e ações devem se ajustar à largura disponível sem gerar rolagem
horizontal.

O cadastro funciona sem configuração prévia de vigência.

### 9.1 Identificação

Campos:

```text
Código
Nome fantasia
Objeto
Cliente
Estado
Situação
```

### 9.2 Responsáveis

Campos:

```text
Gestor
Diretor
```

### 9.3 Prazos e vigência

Campos persistidos:

```text
Data Início da Execução
Data de encerramento da execução
Data Início da Vigência
Data de encerramento da vigência contratual
```

Quando aplicável, apresentar também os valores derivados retornados pelo domínio:

```text
Prazo de execução
Prazo de vigência
Dias restantes
Status de vigência
Semáforo
```

Valores derivados são somente leitura.

### 9.4 Informações financeiras

Campos:

```text
Valor contratual
Saldo estimado
Percentual executado
Reajuste disponível
```

A disponibilidade dos campos deve respeitar separadamente as permissões de visualização e edição de valores.

Os campos financeiros protegidos são:

```text
Valor contratual
Saldo estimado
Percentual executado
Valor da garantia
```

`Valor contratual`, `Saldo estimado` e `Valor da garantia` devem ser exibidos e
editados no padrão brasileiro (`R$ 1.234,56`). Antes da submissão, a interface
envia o decimal normalizado (`1234.56`) para validação no backend. Campos
opcionais vazios permanecem vazios e não são convertidos em zero.

`Percentual executado` mantém seu controle numérico próprio e não utiliza a
máscara monetária.

Criar Contrato exige conjuntamente:

```text
licitacoes.contratos.criar
licitacoes.contratos.editar_valor
```

### 9.5 Garantias

Campos:

```text
Tipo de garantia
Valor da garantia
Vigência da garantia
```

Cada garantia aparece em grupo numerado, com os três campos opcionais. Um grupo
vazio é exibido inicialmente. “Adicionar garantia” inclui outro grupo;
“Remover garantia” deixa a remoção pendente e “Desfazer” restaura seus dados e
sua posição antes de salvar. Alterações persistem somente ao salvar o contrato.
Grupos novos vazios são ignorados; limpar um item salvo não o exclui.

Após salvar uma edição, as consultas de contratos são invalidadas e a resposta
anterior de edição é descartada. Reabrir “Editar” pela navegação interna carrega
a coleção e a versão atuais, sem exigir recarregamento completo da página.

O formulário preserva entradas em falha, contextualiza erros por garantia e
mantém foco ao adicionar, remover, desfazer e apresentar erros. Grupos usam
colunas responsivas e controles existentes CurrencyInput e DatePicker. Tipo
acima de 100 caracteres apresenta mensagem em português com o número do grupo.

`Valor da garantia` segue a proteção financeira da seção 9.4. Sem `editar_valor`,
remoção de itens salvos fica desabilitada; inclusão sem valor, tipo e vigência
continuam disponíveis. Detalhe mostra todas as garantias em ordem de cadastro.

### 9.6 Outras informações

Campos:

```text
Aditivo recomendado
Observações
```

### 9.7 Ações

Ao final do formulário:

```text
Cancelar
Salvar contrato
```

Após a criação bem-sucedida, a interface deve apresentar uma única confirmação
de sucesso e navegar para a listagem de Contratos, onde o novo registro fica
disponível.

O botão de salvar habilitado deve apresentar cursor de ação. Durante o envio,
o estado desabilitado deve comunicar visualmente que a ação está indisponível.

---

## 10. Edição de Contrato

A edição deve reutilizar a mesma organização visual do cadastro.

Não criar uma estrutura de formulário diferente apenas para edição.

Somente modo, dados iniciais, destino de cancelamento, texto da ação e regras de
permissão variam entre os dois fluxos.

### 10.1 Código

O código pode ser preenchido, alterado ou apagado na edição e reativação,
respeitando formato e unicidade entre ativos quando informado.

### 10.2 Valores financeiros

As permissões de editar contrato e editar valores são independentes.

Alterar qualquer campo financeiro protegido exige conjuntamente:

```text
licitacoes.contratos.editar
licitacoes.contratos.editar_valor
```

Quando o usuário puder editar o contrato, mas não puder editar valores:

- campos financeiros permanecem visíveis se houver permissão de visualização;
- campos financeiros ficam desabilitados para edição;
- apresentar tooltip informando a ausência de permissão.

Tooltip sugerido:

```text
Você não possui permissão para editar valores contratuais.
```

Quando o usuário também não possuir permissão para visualizar valores:

- mascarar os valores;
- manter os controles não editáveis;
- nunca disponibilizar o valor real no payload entregue ao cliente sem autorização.

---

## 11. Responsáveis inativos

A consulta de contratos que possuam Gestor ou Diretor inativo continua permitida.

Na visualização, indicar o estado do responsável.

Exemplo:

```text
Gestor
João da Silva
Inativo
```

Na edição, qualquer responsável inelegível deve ser substituído ou removido
antes que a alteração possa ser salva.

Exemplo de mensagem:

```text
Selecione um responsável ativo para salvar as alterações.
```

Não ocultar o responsável histórico apenas por estar inativo.

---

## 12. Inativação de Contrato

A inativação deve exigir confirmação explícita.

Utilizar dialog de confirmação.

Exemplo conceitual:

```text
Inativar contrato?

O contrato deixará de aparecer nas consultas de registros ativos
e não poderá ser utilizado em novas associações.

[Cancelar] [Inativar contrato]
```

Não exigir justificativa de inativação se essa regra não existir no domínio.

---

## 13. Reativação de Contrato

A reativação possui fluxo próprio.

Utilizar dialog dedicado.

Campos:

```text
Código atual
Novo código
Justificativa
```

O novo código deve iniciar preenchido com o código atual.

A justificativa permanece opcional conforme a regra vigente.

Exemplo:

```text
Reativar contrato

Código atual
ctr-017

Novo código
[ctr-017]

Justificativa
[opcional]

[Cancelar] [Reativar]
```

O código pode permanecer igual ou ser alterado durante esse fluxo, respeitando as validações do domínio.

---

## 14. Vigência fixa

Sem botão, drawer ou controles de configuração. A interface exibe as bolinhas
verde, amarela e vermelha recebidas do backend junto ao texto do status.
Os limites fixos e estados neutros estão em [Regras de negócio](REGRAS_DE_NEGOCIO.md).
Filtros de vigência e semáforo não dependem de configuração prévia.

---

## 15. Clientes

Clientes utiliza uma experiência mais simples que Contratos.

A tela é composta por:

```text
Listagem
Criação em modal
Edição em modal
Inativação
Reativação
```

---

## 16. Listagem de Clientes

### 16.1 Cabeçalho

Apresentar:

```text
Clientes
[Novo cliente]
```

quando a criação estiver autorizada.

### 16.2 Busca

Buscar por nome.

### 16.3 Filtro

Disponibilizar:

```text
Ativos
Inativos
Todos
```

### 16.4 Tabela

Colunas mínimas:

```text
Nome
Status
Ações
```

---

## 17. Cadastro e edição de Cliente

Criar e editar Cliente através de modal.

Não utilizar página própria para esse fluxo.

O modal deve respeitar as regras de:

- nome obrigatório;
- unicidade normalizada;
- concorrência por versão;
- reativação de registro inativo.

Não transformar tentativa de cadastrar novamente um Cliente inativo em novo registro quando o domínio exigir reativação.

CNPJ aparece antes de Nome, com máscara `XX.XXX.XXX/XXXX-XX`, aceitando números
e letras e validando os dígitos verificadores. Ao completar um documento válido,
o formulário aguarda 500 ms sem alterações e consulta a CNPJá pelo backend.
A edição com CNPJ salvo também consulta ao abrir. O card abaixo do campo exibe
razão social e situação cadastral na Receita, com badge verde claro e bolinha
verde para ATIVA (sem diferenciar maiúsculas/minúsculas) e vermelho para qualquer
outro status. O aviso sobre regularidade fiscal não é exibido no card;
carregamento, erro e ação
`Tentar novamente` ficam próximos do campo, com anúncio acessível.

O nome recebe a razão social somente se vazio ou ainda igual ao último valor
preenchido automaticamente. Nomes salvos e alterações manuais são preservados;
`Usar razão social` permite substituição explícita. Alterar ou apagar CNPJ limpa
o card, ignora respostas antigas e limpa o nome somente quando ainda automático.
Falhas de consulta e situação diferente de ATIVA não bloqueiam o salvamento.

---

## 18. Ações de Clientes

### Cliente ativo

```text
Editar
Inativar
```

### Cliente inativo

```text
Reativar
```

As ações exibidas devem respeitar as permissões efetivas do usuário.

---

## 19. Auditoria de Licitações

Auditoria deve possuir página própria acessível diretamente pela sidebar quando autorizada.

A página é somente para consulta.

### 19.1 Estrutura

Apresentar:

```text
Auditoria

[Filtros]

Tabela de eventos
```

### 19.2 Filtros desejados

Quando suportados pelos dados efetivamente persistidos:

- período;
- usuário;
- entidade;
- operação;
- contrato.

Não criar filtros para informações que a auditoria atual não persiste.

Antes da implementação, inspecionar o schema e o fluxo real da auditoria para confirmar quais filtros podem ser suportados.

### 19.3 Resultado

A tabela deve apresentar somente informações existentes no modelo real de auditoria.

Este documento não define campos inexistentes como:

- endereço IP;
- user agent;
- estado anterior/completo;
- estado posterior/completo;

a menos que estejam efetivamente persistidos ou sejam aprovados posteriormente.

### 19.4 Valores financeiros

`auditoria.visualizar_licitacoes` não concede acesso financeiro.

Valores financeiros presentes nos eventos somente podem ser retornados quando o
usuário também possuir `licitacoes.contratos.visualizar_valores`. A redaction
deve ocorrer no backend.

---

## 20. Permissões na interface

A interface deve adaptar:

- navegação;
- ações;
- campos;
- valores sensíveis;

às permissões do usuário.

Ocultar ou desabilitar componentes no frontend não substitui autorização server-side.

Toda operação protegida deve continuar sendo validada no backend.

### 20.1 Consulta

Utilizar as permissões existentes para decidir acesso às telas correspondentes.

### 20.2 Valores

Tratar separadamente:

```text
visualizar valores
editar valores
```

Um usuário pode possuir uma sem possuir a outra.

Campos protegidos:

```text
valorContratual
saldoEstimado
percExecutado
garantias[].valorGarantia
```

Criar Contrato exige `licitacoes.contratos.criar` e
`licitacoes.contratos.editar_valor`. Alterar campos protegidos exige
`licitacoes.contratos.editar` e `licitacoes.contratos.editar_valor`.

### 20.3 Auditoria

Somente:

```text
auditoria.visualizar_licitacoes
```

autoriza acesso à interface de Auditoria de Licitações.

Essa permissão não autoriza visualizar valores financeiros. Para receber valores
reais nos eventos, o usuário também deve possuir
`licitacoes.contratos.visualizar_valores`.

---

## 21. Estados da interface

As principais superfícies devem prever explicitamente:

- loading;
- empty state;
- erro;
- sucesso de ação;
- conflito de concorrência quando aplicável.

Não depender exclusivamente de loading global da página.

### 21.1 Empty state de Contratos

Quando nenhum contrato existir, apresentar uma mensagem funcional e, quando autorizado, ação para criação.

### 21.2 Empty state de Clientes

Mesmo comportamento, respeitando a permissão de criação.

### 21.3 Resultado vazio de filtro

Diferenciar:

```text
nenhum registro cadastrado
```

de:

```text
nenhum registro corresponde aos filtros aplicados
```

---

## 22. Concorrência

As entidades que utilizam `versao` devem respeitar o controle de concorrência existente.

Em caso de conflito entre a versão carregada e a versão persistida:

- não sobrescrever silenciosamente;
- informar que o registro foi alterado;
- solicitar atualização/recarregamento dos dados conforme o fluxo técnico definido pelo projeto.

---

## 23. Responsividade

O ERP é prioritariamente uma aplicação desktop, mas as telas devem continuar funcionais em viewport reduzido.

### 23.1 Tabelas

Não remover informações críticas apenas para forçar todas as colunas na largura disponível.

Utilizar o padrão já adotado pelo ERP para tratamento responsivo de tabelas.

### 23.2 Formulários

Formulários em múltiplas colunas no desktop devem colapsar de forma previsível em telas menores.

### 23.3 Drawer e dialogs

Devem permanecer utilizáveis em resoluções menores sem perda de ações ou campos obrigatórios.

---

## 24. Consistência visual

Licitações deve seguir o padrão visual e estrutural já estabelecido pelas demais superfícies autenticadas do ERP.

Não criar um design system próprio para Licitações.

Antes da implementação, inspecionar componentes e padrões já existentes no projeto para reutilizar:

- layout;
- espaçamento;
- tipografia;
- botões;
- tabelas;
- filtros;
- dialogs;
- drawers;
- formulários;
- feedback;
- loading;
- empty states.

Reutilização deve ocorrer quando o componente existente for adequado.

Não duplicar componentes somente para personalização local do módulo.

## 25. Fora do escopo desta especificação

Este documento não aprova automaticamente:

- novos campos de domínio;
- novas situações de contrato;
- novos níveis de permissão;
- novas faixas de vigência;
- mudança do algoritmo de vigência;
- novos dados de auditoria;
- alteração da arquitetura;
- alteração das regras de autenticação;
- redesign geral do ERP.

Qualquer necessidade identificada durante a implementação deve ser validada contra a documentação normativa correspondente.

## 26. Critérios gerais de aceite

A implementação da interface de Licitações deve garantir que:

- a sidebar exponha apenas áreas autorizadas;
- Contratos não possua página intermediária de Licitações;
- Contratos tenha listagem com filtros definidos neste documento;
- código anteceda nome fantasia na tabela;
- nome fantasia seja o rótulo operacional do contrato;
- objeto continue disponível;
- valores sejam protegidos conforme permissão;
- detalhes de Contrato utilizem página própria;
- cadastro e edição utilizem página própria com formulário em seções;
- Clientes utilizem modal para cadastro e edição;
- ativos, inativos e todos possam ser filtrados;
- reativação de Contrato utilize fluxo específico;
- responsável inativo não impeça consulta;
- responsável inelegível impeça salvamento até substituição ou remoção;
- vigência utilize valores calculados pelo domínio;
- criação de Contrato funcione sem configuração prévia de vigência;
- criação de Contrato exija conjuntamente as permissões de criar e editar valores;
- alteração de campos financeiros protegidos exija conjuntamente as permissões de editar Contrato e editar valores;
- Auditoria respeite os dados realmente persistidos;
- Auditoria aplique redaction financeira no backend quando faltar `licitacoes.contratos.visualizar_valores`;
- loading, empty state e erro sejam tratados;
- frontend não seja utilizado como única camada de autorização;
- testes sejam implementados conforme o padrão TDD do projeto.

### Contratos incompletos — DAN-75

Detalhes, listagem e CSV apresentam campos ausentes como “Não informado”.
A identificação usa nome fantasia, código ou “Contrato sem identificação — <ID>”.
Sem início ou fim da vigência, apresentar “Vigência não informada”, sem semáforo.
Prazos de execução e vigência são apresentados somente com o respectivo par de
datas preenchido. As referências no RH e na auditoria usam a mesma identificação.
