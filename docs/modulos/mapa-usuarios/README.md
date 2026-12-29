# Mapa de usuários (`/`)

## Objetivo

A rota inicial autenticada (`/`) exibe a saudação e, acima do mapa, a busca por nome ou telefone funcional, os filtros de presença e o botão de atualização. A busca e a presença filtram a lista abaixo do conjunto. O mapa mantém os pontos disponíveis e os contadores mostram os totais gerais.

Em telas largas, os cartões de aniversariantes e próximos eventos ficam à direita do mapa. Em telas estreitas, vêm depois dele. Quando o navegador bloqueia a localização, uma faixa abaixo do mapa permite tentar novamente ou dispensar o aviso. Na lista, selecione o nome de uma pessoa com localização disponível para centralizar e ampliar seu ponto no mapa.

## Próximos eventos

O Início exibe até dois eventos atuais ou futuros do [Calendário](../calendario/README.md), filtrados pelo público do funcionário. Se houver outros, o cartão informa a quantidade restante acima de “Ver calendário”. No computador, a altura do mapa acompanha a coluna dos dois cartões. O acesso de gestão não inclui eventos de terceiros nessa lista.

## Saudação e aniversariantes

A saudação usa o primeiro nome do perfil em uso, quando disponível, e a data por extenso em português. O relógio segue Brasília (`America/Sao_Paulo`). O dia começa com “Bom dia” às 5h, “Boa tarde” às 12h e “Boa noite” às 18h.

Quem tem acesso ao Início, inclusive com apenas Portais básicos, pode consultar os aniversariantes de todas as UFs. O Início e o Calendário incluem todos os funcionários com vínculo ativo no RH (`data_desligamento IS NULL`), mesmo sem conta ou com conta inativa, independentemente de localização e presença. Apenas contas regulares ativas podem fornecer o nome de exibição e a foto autorizada. Na ausência desses dados, o cartão usa o nome do RH e as iniciais.

O cartão mostra o total e até três pessoas. No mês atual, aniversariantes de hoje têm prioridade, seguidos dos próximos e dos já celebrados. Nos demais meses, a ordem é por dia e nome. A lista reflete os vínculos atuais, sem histórico por ano. O dia 29/02 aparece em fevereiro, com destaque apenas na própria data.

As setas percorrem os meses de forma circular. Também é possível escolher um mês diretamente ou voltar ao atual. **Ver todos** abre o painel com o mesmo mês e busca por nome sem distinguir acentos e maiúsculas. Trocar o mês ou fechar limpa a busca. O painel fecha pelo X, por Esc ou por clique externo e preserva o mês escolhido.

Na passagem de `/login` para `/`, a abertura de 25 anos da CIFRA revela a própria tela inicial em cerca de 2,5 segundos. Clique, toque ou Esc encerra a animação. Ela é dispensada com movimento reduzido, ao recarregar a página ou ao voltar de outro módulo. A abertura não altera os destinos definidos pela autenticação.

O mapa e a lista indicam o carregamento inicial com a órbita da logo oficial da CIFRA.
Ao clicar em **Atualizar**, a órbita aparece na área da lista até a consulta
terminar. As consultas periódicas mantêm os resultados visíveis.

## Regras de domínio

- **Acesso:** qualquer usuário autenticado (incluindo contas com apenas o perfil `Portais básicos`).
- **Público exibido:** somente contas com `tipoUsuario = REGULAR` e `status = ATIVO`, de todos os estados (`ufLotacao` não restringe a listagem). Contas `ADMIN`, `AGUARDANDO_ACESSO` e `INATIVO` não entram.
- **Presença online:** um usuário é considerado **Online** quando possui sessão ativa válida em `sessoes_aplicacao`, não marcou saída posterior (`offline_em`) e enviou *heartbeat* em `presencas_usuarios` dentro dos últimos 120 segundos.
  - **Online:** marcador verde com pulso suave (respeitando `prefers-reduced-motion`).
  - **Offline:** marcador cinza na última localização válida registrada.
  - **Sem localização:** não aparece no mapa, mas aparece na tabela abaixo com a indicação de indisponibilidade.
- **Preservação de coordenadas:** se o usuário já possui uma localização salva e uma nova leitura falha ou tem permissão negada, a presença online continua sendo atualizada sem apagar a última coordenada válida.
- **Incorporação:** durante incorporação de usuários, o rastreador não envia presença nem localização para não sobrescrever os dados da conta incorporada.
- **Nome e foto de exibição:** o mapa prioriza o nome próprio da conta (`usuarios.nome`), com *fallback* para o nome do funcionário no RH (`funcionarios.nome`), e usa o identificador do usuário para buscar a foto autorizada por `GET /api/usuarios/[id]/foto`. O CPF fica fora da resposta e da URL do navegador. No [modo Netlify](../../AMBIENTES.md#origem-de-fotos-do-rh), o servidor usa o CPF do vínculo atual na URL enviada à hospedagem e revalida o acesso antes de usar uma foto em memória. O acesso exige sessão válida e conta própria, visibilidade no mapa ou permissão de consulta administrativa.
- **Telefone funcional:** campo opcional `telefone_funcional` em `usuarios`, exibido no hover/clique do marcador e na tabela, editável pelo próprio usuário no modal de perfil e gerenciável no módulo Administração → Usuários (criação e edição auditada com permissão `admin.usuarios.editar`).

## Endpoints privados (`Cache-Control: no-store`)

- `GET /api/mapa/aniversariantes?mes=12` — exige autenticação e lotação válida para contas regulares. Aceita um único mês de 1 a 12. Retorna somente `nome`, `fotoId` autorizado ou nulo, `dia` e `mes`. O banco extrai os dois componentes da data sem retornar o ano. A consulta é independente da atualização periódica do mapa.
- `GET /api/mapa/usuarios` — retorna resumo (`total`, `online`, `offline`) e lista sanitizada dos usuários regulares ativos.
- `POST /api/presenca` — recebe *heartbeat* com localização opcional ou evento `offline`.
- `PATCH /api/administracao/usuarios/[id]/telefone-funcional` — atualiza o telefone funcional de conta regular com concorrência otimista por `versao` e auditoria administrativa.

## Banco e segurança

- A migration `0039_mapa_presenca_telefone_funcional` cria as presenças com RLS e adiciona o telefone funcional.
- A migration `0041_preferencia_foto` preserva fotos vinculadas ao CPF do funcionário correspondente na migração, desativa a preferência na mudança de vínculo e impede ativação sem funcionário. O código novo ignora a coluna legada de CPF.
- Migration `0040_perfil_usuario_nome_foto` adiciona `nome` em `cadastros_pendentes` e `nome` e `foto_cpf` em `usuarios` (com constraint `CHECK` para 11 dígitos numéricos).
