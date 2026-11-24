# GTI · Gestão de portais

Em **GTI → Gestão de portais**, quem possui `portais.administracao.visualizar` consulta cadastros ativos e inativos. A permissão `portais.administracao.gerenciar` permite criar rascunhos e editar o conteúdo de portais inativos. O rascunho pode começar só com nome e tipo. O nome é único inclusive entre cadastros inativos.

Os itens seguem a ordem exibida. Cada um tem nome único no portal e endereço de acesso obrigatório. Imagem, base e acesso aceitam texto livre. Base e horário pertencem aos painéis de BI. Para mudar para Links e formulários, limpe esses campos nos itens indicados.

Os locais disponíveis são as áreas Operacional e Comercial de Alagoas, Sergipe e Pernambuco. Portal e itens aceitam responsáveis ativos. O formulário exibe o contato atual e avisa quando um responsável vinculado precisa de substituição. Alterar outro campo preserva esse vínculo.

A edição exige a versão do cadastro. Uma versão desatualizada exige recarga. Cada gravação registra um evento GTI na mesma transação, com executor, portal, versão e correlação. O histórico omite endereços de acesso, base, imagem e e-mails de contato.
