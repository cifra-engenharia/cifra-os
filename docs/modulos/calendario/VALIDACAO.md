# Calendário corporativo — validação local das correções

Ambiente Windows com Supabase no Docker. As integrações usaram dados próprios no schema `test` e respostas simuladas do Google. A conferência de interface usou o servidor local `dev`. Nenhuma chamada de escrita foi feita no Google real.

## Etapa 1 — Integridade

| Caso | Antes | Depois |
| --- | --- | --- |
| Envio | A versão antiga retornava sucesso mesmo depois de liberar detalhes na nova. | O servidor recusa a revisão anterior com 409 na inclusão e na atualização, conserva a versão da cópia e bloqueia perda de acesso. A tela exige conferir a mudança. O envio confirmado inclui a descrição nova. |
| Cancelamento | Após atualizar a grade, a janela antiga enviava a versão nova. | A confirmação antiga fica indisponível. A tentativa direta com versão antiga falha. A revisão atual gera uma única alteração, auditoria e notificação por destinatário mesmo com setor e pessoa sobrepostos. |
| Rascunho | A falha da consulta desmontava o formulário. | Criação e edição mantêm título, descrição, período, público e privacidade após falha e nova consulta. O salvamento envia uma única requisição com a versão original na edição. |

## Etapa 2 — Funcionamento

| Caso | Antes | Depois |
| --- | --- | --- |
| Desconexão | O filtro local ignorava uma cópia futura e incluía uma encerrada. A falha era genérica. | A remoção usa o fim remoto e a versão do recurso. Após uma falha e nova tentativa, somente as duas futuras são excluídas. Outra conta fica intacta. Sem a opção marcada não há exclusão. |
| Início | A resposta trazia dados mensais e da conta mesmo sem eventos. | Conferidos zero a quatro elegíveis, ordem, limite, evento em andamento, encerrado hoje, cancelado e fora do público. A API local devolveu HTTP 200 com apenas os cinco campos do cartão. O teste do link confere mês e identificador. |
| Meia-noite | O evento ocupava um dia extra e aparecia no mês seguinte. | Testados 00h, 00h01 e dia inteiro em março/abril e dezembro/janeiro. Grade e lista usam a consulta mensal corrigida. O Google recebe o fim exclusivo no dia 2 para o dia inteiro encerrado no dia 1. |

## Etapa 3 — Consultas e manutenção

A consulta mensal trazia a lista de funcionários para quem podia editar ou criar. A consulta separada verifica a permissão e carrega as opções sob demanda. A grade distribui cada item uma vez pelos dias ocupados dentro do mês. A prévia aplica a união dos critérios a uma lista única de contas.

Medição local com 150 eventos sintéticos de uma hora, descrição de 250 caracteres e três contas de teste. Cinco execuções por versão com a mesma distribuição de eventos. Contagem de comandos pelo cliente PostgreSQL, volume do JSON em UTF-8 sem compressão e montagem React em jsdom com dados em memória após um aquecimento. Os tempos medem apenas a montagem, sem rede ou pintura de tela.

| Medida | Antes | Depois |
| --- | ---: | ---: |
| Consultas do mês | 8 | 7 |
| Bytes do mês | 96.251 | 95.773 |
| Consultas do Início | 7 | 4 |
| Bytes do Início | 2.120 | 425 |
| Mediana da montagem do mês | 450,1 ms | 431,9 ms |

O registro SQL do Início passou de ordenação sem limite a `LIMIT $10 OFFSET $11` com parâmetros 3 e 0. A variação de tempo em cinco amostras não demonstra ganho estável.

O fluxo manual antes zerava a preferência automática antiga. Agora ela permanece intacta e inerte. A API rejeita as ações automáticas e gerais. A conexão e o envio simulados usam apenas os quatro parâmetros documentados. Não houve alteração de schema, permissões ou migration nestas correções.

## Interface

Chromium em 1.366 × 844 e 390 × 844. Conferidos navegação mensal e Google Agenda com conta local. Com respostas sintéticas no navegador, conferidos detalhes, janela de cancelamento, criação com público específico e opção de remoção na desconexão. Sem transbordamento horizontal no editor. Nenhuma permissão local foi alterada.

## Verificações executadas

- `npm test -- src/modules/calendario --maxWorkers=2` passou nos 23 testes do módulo. Os quatro testes de `src/modules/mapa-usuarios/components/inicio-mapa-view.test.tsx` também passaram.
- `npm run test:integration -- tests/integration/calendario` passou nos seis cenários de integração.
- `npm run typecheck`, `npm run lint` e `npm run build:dev` passaram. A compilação local gerou 78 páginas.
- Revisados `git status`, `git diff --stat`, `git diff` e os arquivos novos do calendário. Não houve publicação.
