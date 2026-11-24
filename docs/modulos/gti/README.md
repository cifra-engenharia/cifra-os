# GTI · Gestão de portais

Em **GTI → Gestão de portais**, quem possui `portais.administracao.visualizar` consulta cadastros ativos e inativos. A permissão `portais.administracao.gerenciar` permite criar rascunhos e editar o conteúdo de portais ativos e inativos. Na listagem, **Novo portal** abre o formulário de cadastro. Selecione o nome de um portal para editar. O painel **Publicação** reúne o salvamento e as ações de situação disponíveis para o usuário. O rascunho pode começar só com nome e tipo. O nome é único inclusive entre cadastros inativos.

Os itens seguem a ordem exibida. **Remover item** retira a linha do formulário imediatamente. A remoção é gravada ao selecionar **Salvar portal**. Cada um tem nome único no portal e endereço de acesso obrigatório. Imagem, base e acesso aceitam texto livre. Base e horário pertencem aos painéis de BI. Para mudar para Links e formulários, limpe esses campos nos itens indicados.

Os locais disponíveis são as áreas Operacional e Comercial de Alagoas, Sergipe e Pernambuco. Portal e itens aceitam responsáveis ativos. O formulário exibe o contato atual e avisa quando um responsável vinculado precisa de substituição. Alterar outro campo preserva esse vínculo.

A edição exige a versão do cadastro. Uma versão desatualizada exige recarga. Cada gravação registra um evento GTI na mesma transação, com executor, portal, versão e correlação. O histórico omite endereços de acesso, base, imagem e e-mails de contato.

A gestão com `portais.administracao.alterar_status` pode publicar, retirar e reativar o portal. A publicação exige descrição curta, responsável, local e item válido. Sem concessão, a tela avisa “Nenhum perfil possui acesso”. A retirada preserva os vínculos. Na reativação, os perfis ativos vinculados recuperam o acesso.

Quem edita pode atualizar o conteúdo publicado, mantendo os requisitos de publicação. A mudança vale imediatamente em todos os locais. Conteúdo e situação usam a mesma versão. Quando outra pessoa salva primeiro, a operação atrasada recebe conflito e o formulário indica a necessidade de recarga.
