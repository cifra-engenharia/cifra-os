# Mapa de usuários (`/`)

## Objetivo

A rota inicial autenticada (`/`) exibe um mapa interativo construído com **Leaflet** ocupando 100% da largura disponível da área principal, seguido por barra de pesquisa e listagem de usuários.

## Regras de domínio

- **Acesso:** qualquer usuário autenticado (incluindo contas com apenas o perfil `Portais básicos`).
- **Público exibido:** somente contas com `tipoUsuario = REGULAR` e `status = ATIVO`, de todos os estados (`ufLotacao` não restringe a listagem). Contas `ADMIN`, `AGUARDANDO_ACESSO` e `INATIVO` não entram.
- **Presença online:** um usuário é considerado **Online** quando possui sessão ativa válida em `sessoes_aplicacao`, não marcou saída posterior (`offline_em`) e enviou *heartbeat* em `presencas_usuarios` dentro dos últimos 120 segundos.
  - **Online:** marcador verde com pulso suave (respeitando `prefers-reduced-motion`).
  - **Offline:** marcador cinza na última localização válida registrada.
  - **Sem localização:** não aparece no mapa, mas aparece na tabela abaixo com a indicação de indisponibilidade.
- **Preservação de coordenadas:** se o usuário já possui uma localização salva e uma nova leitura falha ou tem permissão negada, a presença online continua sendo atualizada sem apagar a última coordenada válida.
- **Incorporação:** durante incorporação de usuários, o rastreador não envia presença nem localização para não sobrescrever os dados da conta incorporada.
- **Telefone funcional:** campo opcional `telefone_funcional` em `usuarios`, exibido no hover/clique do marcador e na tabela, e gerenciável no módulo Administração → Usuários (criação e edição auditada com permissão `admin.usuarios.editar`).

## Endpoints privados (`Cache-Control: no-store`)

- `GET /api/mapa/usuarios` — retorna resumo (`total`, `online`, `offline`) e lista sanitizada dos usuários regulares ativos.
- `POST /api/presenca` — recebe *heartbeat* com localização opcional ou evento `offline`.
- `PATCH /api/administracao/usuarios/[id]/telefone-funcional` — atualiza o telefone funcional de conta regular com concorrência otimista por `versao` e auditoria administrativa.

## Banco e segurança

- Migration `0039_mapa_presenca_telefone_funcional` adiciona `telefone_funcional` em `usuarios` e cria `presencas_usuarios` com constraints de faixa geográfica e **RLS** habilitada sem policies diretas (somente acesso via backend).
