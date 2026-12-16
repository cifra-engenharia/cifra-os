# Mapa de usuários (`/`)

## Objetivo

A rota inicial autenticada (`/`) exibe um mapa interativo construído com **Leaflet** ocupando 100% da largura disponível da área principal, seguido por barra de pesquisa e listagem de usuários.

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
- **Nome e foto de exibição:** o mapa prioriza o nome próprio da conta (`usuarios.nome`), com *fallback* para o nome do funcionário no RH (`funcionarios.nome`), e usa o identificador do usuário para buscar a foto autorizada por `GET /api/usuarios/[id]/foto`. O CPF fica fora da resposta e da URL. O acesso exige sessão válida e conta própria, visibilidade no mapa ou permissão de consulta administrativa.
- **Telefone funcional:** campo opcional `telefone_funcional` em `usuarios`, exibido no hover/clique do marcador e na tabela, editável pelo próprio usuário no modal de perfil e gerenciável no módulo Administração → Usuários (criação e edição auditada com permissão `admin.usuarios.editar`).

## Endpoints privados (`Cache-Control: no-store`)

- `GET /api/mapa/usuarios` — retorna resumo (`total`, `online`, `offline`) e lista sanitizada dos usuários regulares ativos.
- `POST /api/presenca` — recebe *heartbeat* com localização opcional ou evento `offline`.
- `PATCH /api/administracao/usuarios/[id]/telefone-funcional` — atualiza o telefone funcional de conta regular com concorrência otimista por `versao` e auditoria administrativa.

## Banco e segurança

- A migration `0039_mapa_presenca_telefone_funcional` cria as presenças com RLS e adiciona o telefone funcional.
- A migration `0041_preferencia_foto` preserva fotos vinculadas ao CPF do funcionário correspondente na migração, desativa a preferência na mudança de vínculo e impede ativação sem funcionário. O código novo ignora a coluna legada de CPF.
- Migration `0040_perfil_usuario_nome_foto` adiciona `nome` em `cadastros_pendentes` e `nome` e `foto_cpf` em `usuarios` (com constraint `CHECK` para 11 dígitos numéricos).
