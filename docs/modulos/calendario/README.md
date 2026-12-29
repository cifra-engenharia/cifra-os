# Calendário corporativo

O menu geral abre /calendario. Na tela inicial, Próximos eventos mostra até dois compromissos destinados ao usuário. No computador há mês e lista. No celular a lista é a visualização principal. O filtro de aniversariantes usa os dados do Início e salva a preferência na conta. Os aniversários não vão para o Google.

Na grade, os compromissos aparecem antes dos aniversários do mesmo dia. O horário de início tem uma linha própria nos eventos com hora marcada. O assunto pode ocupar até duas linhas. Os aniversários aparecem com um ponto rosa e o nome da pessoa.

No mês atual, a lista começa em **Hoje** e segue com **Próximos dias**. Um evento de vários dias que inclui hoje aparece uma vez, em Hoje. **Ver eventos anteriores** permite consultar os itens dos dias passados que atendem aos filtros, inclusive quando não há próximos eventos. Nos demais meses, a lista mostra o mês inteiro em ordem cronológica.

Ao trocar de mês pelas setas ou pelo botão Hoje, o título, os filtros e os controles de navegação permanecem disponíveis. A lista recolhe os dias anteriores. Só a área dos dias ou da lista mostra o carregamento, sem exibir os compromissos do mês anterior.

O retorno do Google e os links diretos de eventos abrem a janela correspondente uma única vez. O calendário remove os parâmetros `google` e `evento` do endereço e preserva o mês indicado no link. Atualizar a página não reabre a janela nem envia eventos ao Google.

Na grade e na lista, selecione um evento para consultar descrição, período, local, link, público e responsável, conforme os dados cadastrados. Quem pode editar o evento também pode conferir os critérios do público específico e expandir a lista de destinatários atuais. Aniversários abrem uma janela de consulta com nome, foto autorizada ou iniciais, dia e mês. Feche pelo X, por Esc ou com um clique fora da janela.

## Consultas

O Início chama `GET /api/calendario?proximos`. O banco filtra público, cancelamento e término no horário de Brasília antes de ordenar por início e identificador e limitar a dois. O campo `restantes` indica quantos eventos ficaram fora da prévia, com os mesmos filtros e sem limite de mês. O aviso aparece apenas se houver pelo menos um restante. Eventos em andamento participam. Cada item contém apenas `id`, `titulo`, `inicio`, `categoria` e `diaInteiro`.

A consulta mensal não inclui o cadastro de funcionários. O formulário solicita `?publico` ao criar ou `?publico&evento=<id>` ao editar. Os detalhes de um evento restrito também usam a segunda consulta para quem pode editá-lo. O servidor verifica a permissão de criação ou a de edição conforme a autoria.

Eventos com horário deixam de ocupar a grade e a lista no instante do término. Um fim às 00h não ocupa o dia seguinte. Eventos de dia inteiro incluem a última data e usam o dia seguinte como fim exclusivo no Google.

## Acesso e publicação

Contas regulares ativas com vínculo vigente consultam eventos gerais e eventos destinados à sua UF de lotação, ao setor do vínculo ou à própria conta. Basta atender a um dos critérios. A prévia conta cada conta uma vez. A lista é recalculada com os dados atuais. A consulta independe da conexão Google. O tópico Calendário no editor de permissões reúne calendario.eventos.criar, editar_proprios, editar_terceiros, cancelar_proprios e cancelar_terceiros, todos com o mesmo prefixo. A administração de terceiros dá acesso aos eventos fora da audiência pessoal. A autoria não muda na edição.

O formulário aceita eventos únicos, inclusive de vários dias. Datas locais são representadas em ordem ISO até minutos no horário de Brasília. O fim de um evento de dia inteiro inclui a última data indicada. A integração converte esse limite para a data seguinte. A edição e a confirmação de cancelamento usam a versão aberta. Se a consulta de fundo falhar, o formulário mantém o rascunho enquanto a janela estiver aberta. Use **Tentar novamente** sem recarregar a página. Se outra pessoa editar o evento, confira a versão atual antes de cancelar ou refazer a edição. O cancelamento mantém o registro. A publicação pode avisar pelo sino. Alterações de data, horário, local ou link e cancelamentos geram avisos automáticos, sem e-mail. Para eventos restritos o aviso usa título genérico.

A migration 0044_calendario_setores inclui setores, campo opcional no vínculo, eventos, preferências, conexões por conta e cópias, com proteção por linha. Não atribui as novas permissões aos perfis. Escrita, auditoria e avisos de evento usam a mesma transação.

## Integração opcional com o Google

As páginas públicas do aplicativo são [Sobre](../../../src/app/(publico)/sobre/page.tsx) em `/sobre`, [Política de Privacidade](../../../src/app/(publico)/privacidade/page.tsx) em `/privacidade` e [Termos de Uso](../../../src/app/(publico)/termos/page.tsx) em `/termos`. A raiz e o calendário continuam privados. Antes de usar os endereços na identificação do Google, confirme os textos e o contato, publique as páginas e valide os três links sem sessão. Verifique a propriedade do domínio no Google. O domínio autorizado no cadastro do cliente, por si só, não comprova a propriedade.

O consentimento do Google é compartilhado pelos clientes de desenvolvimento e produção do mesmo projeto. Confira o público e os escopos `userinfo.email` e `calendar.app.created`. Enquanto estiver em teste, somente as contas Google indicadas no console podem autorizar. Para validar o retorno, use uma sessão própria de conta regular com vínculo ativo. Confira a agenda secundária e a conta vinculada sem enviar eventos. Após publicar, repita com uma conta fora da lista de teste.

Configure por ambiente, somente no servidor. No .env local, use o prefixo DEV_ antes dos nomes abaixo, por exemplo DEV_CALENDARIO_ORIGIN. O carregador remove o prefixo. Em hospedagem sem .env, use os nomes diretamente. Não registre valores secretos no repositório ou nos logs.

- Ative a Google Calendar API, configure o consentimento para contas externas e um cliente OAuth do tipo aplicação web. Em teste, inclua as contas de teste autorizadas. O retorno autorizado é a origem da aplicação seguida de /api/calendario/google.
- CALENDARIO_ORIGIN deve ser a origem sem barra final, por exemplo http://127.0.0.1:3100 no desenvolvimento. Use HTTPS no ambiente publicado.
- CALENDARIO_CLIENT_ID e CALENDARIO_CLIENT_SECRET identificam o cliente. CALENDARIO_KEY contém 32 bytes aleatórios codificados em Base64 para proteger credenciais com AES-256-GCM. Preserve a chave enquanto houver contas vinculadas. A troca sem migração exige nova autorização.
- O acesso solicita email e https://www.googleapis.com/auth/calendar.app.created. Cada funcionário conecta a própria conta fora da incorporação. A agenda CIFRA — Eventos recebe somente os eventos que a pessoa salva nos detalhes. Conectar a conta não envia eventos.
- A opção de detalhes envia título, descrição, local e link para a conta pessoal. Sem ela, a cópia tem título genérico, intervalo e endereço autenticado. Destinatários não são enviados. Mudanças de público no formulário desativam o compartilhamento de detalhes até uma nova escolha.

## Cópias individuais

Abra um evento destinado à sua conta e clique em **Adicionar ao Google Agenda**. Se ainda não tiver conectado a conta, autorize o Google e volte ao evento para salvar. A operação termina na própria solicitação. Não há envio em lote, agendador, fila de novas tentativas ou sincronização automática. Preferências automáticas antigas não geram envios.

Adicionar, atualizar ou remover uma cópia exige o identificador e a versão conferida. Quando a versão muda, confira os novos dados e a indicação de quais detalhes serão compartilhados. Confirme a revisão e clique novamente na ação desejada. Se o evento sair do seu público, o envio será bloqueado.

Ao abrir um evento com uma cópia registrada, o sistema confere apenas essa cópia no Google. Se ela tiver sido excluída, a opção de adicionar volta a aparecer. Para uma cópia existente, use **Remover da minha agenda** ou, se o evento mudou, **Atualizar no Google Agenda**. Em caso de erro, tente novamente. Uma autorização revogada exige reconexão.

As cópias são independentes. Alterações, cancelamentos, mudanças de público e perda de acesso ao CIFRA OS não modificam nem apagam dados já exportados. Remova cópias de eventos indisponíveis diretamente no Google. Ao desconectar, é possível solicitar a remoção dos eventos futuros ainda vinculados. Por padrão, as cópias são mantidas. Com remoção marcada, vale o término da cópia no Google, inclusive quando o evento mudou de data no CIFRA OS. O sistema preserva as encerradas e verifica a versão da cópia antes de excluir. Em falha parcial, confira a quantidade removida e tente desconectar novamente com a opção marcada. As cópias restantes continuam vinculadas. Se o acesso foi revogado, reconecte a mesma conta primeiro.

## Campos antigos

A integração manual não usa `automatico`, `pendente`, `desconectar` ou `ultima` para decidir ou executar envios. As colunas e os valores existentes foram mantidos. O campo `tentativa` continua em uso para impedir duas escritas simultâneas por conta. Antes de propor a remoção das quatro colunas, conferir dependências em versões implantadas, clientes Prisma, scripts e relatórios, planejar a preservação dos dados e obter autorização específica para uma migration versionada.

Consulte o [registro de validação local](VALIDACAO.md).

Valide com `npm test -- src/modules/calendario` e `npm run test:integration -- tests/integration/calendario`. A integração utiliza o schema test com Google simulado. Confira o envio individual, a ausência de alterações automáticas, as permissões, a exclusão no Google e a recuperação de falhas.
