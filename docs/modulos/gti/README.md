# GTI · Gestão de portais

A barra lateral do GTI oferece **Gestão de portais**, [Gestão de endereços](ENDERECOS.md), **Perfis e Permissões** e
**Usuários** conforme as permissões da pessoa. O endereço `/gti`
encaminha para a primeira opção disponível.

Em **GTI → Gestão de portais**, quem possui `portais.administracao.visualizar` consulta cadastros ativos e inativos. A lista abre em **Ativos**. Busque pelo nome ou selecione **Todos**, **Ativos** ou **Inativos**. Os totais de cada situação acompanham a busca. A permissão `portais.administracao.gerenciar` permite criar rascunhos e editar o conteúdo de portais ativos e inativos. Na listagem, **Novo portal** abre o formulário de cadastro. O nome abre o cadastro e **Editar** aparece para quem pode alterá-lo. O painel **Publicação** reúne o salvamento e as ações de situação disponíveis para o usuário. O rascunho pode começar só com nome e tipo. O nome é único entre os cadastros existentes, inclusive os inativos.

**Excluir** exige as permissões de visualizar, gerenciar e alterar a situação. O diálogo identifica o portal e confirma a exclusão permanente do cadastro, itens, locais e vínculos de acesso. O servidor confere as versões de conteúdo e acesso da lista e revalida as permissões na transação de exclusão. A exclusão, a atualização da revisão dos perfis afetados e o evento de auditoria `EXCLUIR` são confirmados na mesma transação.

Os itens seguem a ordem exibida. **Remover item** retira a linha do formulário imediatamente. A remoção é gravada ao selecionar **Salvar portal**. Cada um tem nome único no portal e endereço de acesso obrigatório. Imagem, base e acesso aceitam texto livre. Base e horário pertencem aos painéis de BI. Para mudar para Links e formulários, limpe esses campos nos itens indicados.

Os locais disponíveis são as áreas Operacional e Comercial de Alagoas, Sergipe, Pernambuco e Piauí. Portal e itens aceitam responsáveis ativos, e a indicação de responsável é opcional. No responsável geral do portal, selecione **Não consta** para cadastrar um e-mail de contato avulso. O e-mail é obrigatório ao escolher essa opção. O formulário exibe o contato atual e avisa quando um responsável vinculado precisa de substituição. Alterar outro campo preserva esse vínculo.

A edição exige a versão do cadastro. Uma versão desatualizada exige recarga. Cada gravação registra um evento GTI na mesma transação, com executor, portal, versão e correlação. O histórico omite endereços de acesso, base, imagem e e-mails de contato.

A gestão com `portais.administracao.alterar_status` pode publicar, retirar e reativar o portal. Quem também pode visualizar portais encontra **Ativar** ou **Inativar** ao lado da situação na listagem. A listagem e o cadastro pedem confirmação e seguem as mesmas regras de publicação. Para publicar ou manter um portal ativo, preencha a descrição curta, selecione pelo menos um local e cadastre pelo menos um item com nome e endereço de acesso. O formulário marca os campos obrigatórios com um asterisco e indica quais podem ser preenchidos depois de salvar o rascunho. Sem concessão, a tela avisa “Nenhum perfil possui acesso”. A retirada preserva os vínculos. Na reativação, os perfis ativos vinculados recuperam o acesso.

Quem edita pode atualizar o conteúdo publicado, mantendo os requisitos de publicação. A mudança vale imediatamente em todos os locais. Conteúdo e situação usam a mesma versão. Quando outra pessoa salva primeiro, a operação atrasada recebe conflito e o formulário indica a necessidade de recarga.

Antes de ativar ou inativar, confira o portal e o efeito da mudança no diálogo. Ao confirmar uma mudança bem-sucedida, edições de conteúdo ainda não salvas são descartadas. O sistema confirma criação, salvamento e mudança de situação com uma notificação. Se a operação falhar, o erro aparece junto à ação e os campos continuam com os valores digitados.

## Acessos a portais

Abra **Perfis com acesso** no cadastro do portal ou **Portais** na linha de um perfil em **Perfis e Permissões**. Quem possui somente `portais.acessos.gerenciar` pode escolher o portal em **Gestão de portais** ou abrir **Perfis e Permissões**, que nesse caso leva à seleção **Acessos por perfil**. A consulta administrativa com `portais.administracao.visualizar` mostra somente os vínculos existentes quando a pessoa não tem a permissão de edição.

Marque ou desmarque as opções e selecione **Revisar alterações**. A prévia lista as concessões, as revogações e os locais de cada portal afetado. Um perfil inativo pode perder um vínculo existente. Conceder um novo acesso exige que o perfil esteja ativo na confirmação.

Na edição por perfil, use **Buscar portal** para filtrar por nome. A lista **Acesso proposto** reúne os portais marcados, e **Sem vínculo** reúne os desmarcados. Os indicadores **A conceder** e **A revogar** identificam mudanças pendentes, que continuam na revisão mesmo quando a busca oculta o portal.

Ao voltar da seleção de acessos, você retorna ao cadastro ou à lista de onde entrou. Quando abre o endereço diretamente, o sistema oferece uma lista disponível para suas permissões. Em **GTI → Usuários** e **Administração → Usuários**, a ação **Gerenciar perfis** abre a atribuição para o usuário selecionado sobre a lista. A busca, os filtros e a página são preservados ao fechar.

As duas telas gravam a mesma relação. Uma alteração de vínculo atualiza a revisão de acessos do portal e do perfil. A confirmação também confere a versão do portal para garantir que o cadastro exibido na prévia ainda está vigente. Se houver conflito, a tela mantém a seleção local até a pessoa recarregar e revisar os vínculos atuais.

Cada portal afetado recebe um evento de auditoria com os perfis adicionados ou removidos, os locais e a revisão de acessos resultante. Uma operação por perfil usa a mesma correlação em todos os eventos. A auditoria e os vínculos são confirmados na mesma transação.

## Consulta de portais por estado e área

**Portais** é a página inicial após o login. O mapa e a lista mostram Alagoas,
Sergipe, Pernambuco e Piauí para todos. Contas regulares só podem abrir o
estado destacado com a indicação **Sua lotação**. O Admin pode escolher
qualquer estado, sem destaque de lotação. A próxima tela destaca o estado
escolhido no mapa e oferece as áreas
**Operacional** e **Comercial** ao lado. Em telas estreitas, as áreas ficam
abaixo do mapa. Os mapas usam as
[malhas territoriais do IBGE](https://www.ibge.gov.br/geociencias/organizacao-do-territorio/malhas-territoriais.html).
As opções de estado e área continuam disponíveis quando a lista está vazia.
Cada área mostra os portais em cartões que abrem o detalhe. Em telas largas,
a imagem fica acima do nome e da descrição. Em telas estreitas, ela vira
uma miniatura lateral. Use o caminho da página para voltar à mesma área ou
escolher outra localização.

A aplicação consulta a sessão e o banco a cada nova leitura. Lista e detalhe
exigem um portal ativo no estado e na área solicitados. Um usuário regular
só pode consultar o estado da própria lotação e precisa de pelo menos um perfil
ativo vinculado ao portal. Links diretos seguem os mesmos critérios. O Admin
dispensa a concessão por perfil. A permissão de gestão e o vínculo como
responsável seguem a mesma regra de consulta dos usuários regulares. Depois
da revogação do último acesso, o cartão desaparece na próxima consulta e o
endereço direto apresenta a mesma página de um portal inexistente.

No detalhe, os recursos aparecem em cartões na ordem cadastrada, lado a
lado em telas largas e empilhados em telas estreitas. Nos painéis de BI, o
cartão mostra base e horário quando cadastrados. Quando houver responsável
específico pelo recurso, o cartão mostra o contato dele. Nos demais casos,
mostra o contato do responsável pelo portal. Os endereços HTTP e HTTPS abrem
em nova aba. Outros valores cadastrados como acesso ou base aparecem em texto.
Na lista, uma imagem ausente ou que falhe é substituída pelo ícone do tipo
do portal.

## Histórico do portal

No cadastro, abra **Histórico** para conferir as mudanças mais recentes.
A consulta exige `portais.administracao.visualizar` e mostra somente os
eventos GTI do portal aberto. Use **Anterior** e **Próxima** para navegar entre
páginas de 20 eventos.

Cada evento mostra a data, a ação, o executor, a versão do portal ou a revisão
de acessos e o identificador de correlação. A tela mostra diferenças de nome,
tipo, situação, responsáveis, locais e itens, além dos perfis concedidos e
revogados. Os nomes de pessoas e perfis são os atuais. Quando o nome está
indisponível, aparece o identificador registrado, se ainda estiver disponível.
Uma alteração no e-mail avulso aparece no histórico sem o endereço. A gravação da auditoria mascara trechos de nomes com separadores de endereço
e guarda somente a indicação de mudança para descrições, horários, imagens,
endereços de acesso e bases. Em novos eventos, a indicação de descrição,
horário, acesso e base de um item identifica o item afetado. Uma mudança de
nome continua indicada quando os dois valores mascarados coincidem. Eventos antigos
continuam consultáveis e recebem a máscara na leitura. Quando o registro
antigo traz somente o marcador geral de itens, a tela indica a edição sem
identificar o endereço específico. Eventos antigos de perfis continuam na
Auditoria administrativa.

O GET `/api/gti/portais/[id]/historico?pagina=2` usa a mesma consulta da tela.
A resposta privada contém `portal`, `pagina`, `paginas`, `total` e
`eventos`. A primeira página é usada quando o parâmetro está ausente,
repetido ou inválido. Um número acima do total abre a última página. A API
retorna 401 para sessão ausente, 403 para falta de permissão, 400 para ID
malformado e 404 para portal inexistente.
