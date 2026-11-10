# BACKLOG DRAFT — Interface de Licitações

> Backlog histórico, sem função operacional: issues e aprovações são mantidas no Linear.
> Não executar a sequência abaixo como plano vigente.
> Registro histórico: a personalização de vigência e o nível de alerta foram
> substituídos em 09/10/2026 pela regra fixa documentada em REGRAS_DE_NEGOCIO.md.

## Premissas consolidadas

- A interface seguirá `docs/modulos/licitacoes/INTERFACE_E_FLUXOS.MD`.
- `nomeFantasia` será o rótulo principal dos contratos; `contrato` continuará disponível como identificação formal.
- Não haverá seed obrigatório de faixas de vigência.
- A criação do primeiro Contrato depende de configuração global de vigência válida.
- `licitacoes.configuracoes_vigencia.editar` autoriza criar, editar, inativar e reordenar faixas.
- Campos financeiros protegidos:
  - `valorContratual`;
  - `saldoEstimado`;
  - `percExecutado`;
  - `valorGarantia`.
- A criação de Contrato exige simultaneamente:
  - `licitacoes.contratos.criar`;
  - `licitacoes.contratos.editar_valor`.
- A alteração de campos financeiros exige simultaneamente:
  - `licitacoes.contratos.editar`;
  - `licitacoes.contratos.editar_valor`.
- Valores financeiros reais somente podem ser retornados a usuários com `licitacoes.contratos.visualizar_valores`.
- Eventos de auditoria também devem sofrer redaction financeira no backend.
- Os antigos BLOQ-001, BLOQ-002, BLOQ-003 e BLOQ-004 estão resolvidos.

---

## LIC-001 — Implementar gestão de Clientes

**Objetivo:** disponibilizar os fluxos de listagem, criação e edição em modal, inativação e reativação de Clientes.

**Escopo:**

- página de listagem;
- busca, filtros e paginação suportados pelo backend;
- estados de carregamento, vazio, erro e ausência de permissão;
- formulários de criação e edição em modal;
- confirmação para inativação e reativação;
- feedback de sucesso e de erros de validação;
- autorização server-side e representação condicional das ações na UI;
- testes dos fluxos e permissões.

**Fora do escopo:**

- fluxo próprio ou página de detalhes do Cliente;
- alterações no modelo de Cliente;
- novas regras de unicidade;
- gestão de Contratos do Cliente;
- refatoração do mecanismo geral de formulários.

**Critérios de aceite:**

- usuários visualizam somente ações autorizadas;
- mutações continuam protegidas no backend;
- conflitos e validações de domínio recebem mensagens adequadas;
- Cliente inativo permanece consultável conforme as regras existentes;
- eventos de auditoria são gerados pelas mutações existentes;
- testes cobrem cenários principais, erros e permissões.

**Dependências:** nenhuma dependência nova; backend, permissões e domínio existentes.

**Impacto provável:**

- rotas e componentes de Licitações;
- integração com services/actions existentes;
- testes de interface e integração relacionados.

**Banco:** nenhuma alteração prevista.

**Segurança:** revisão obrigatória de autorização server-side e exposição de ações.

**Documentação:** atualizar documentação operacional somente se a implementação revelar divergência real.

**Complexidade:** média.

**Granularidade:** adequada.

---

## LIC-002 — Implementar listagem de Contratos

**Objetivo:** criar a página principal de consulta e seleção de Contratos.

**Escopo:**

- tabela ou lista responsiva;
- `nomeFantasia` como rótulo principal;
- identificação formal `contrato` como informação complementar;
- Cliente, status, vigência e demais colunas definidas na especificação;
- busca, filtros e paginação suportados pelo backend;
- navegação para detalhes;
- estados de carregamento, vazio, erro e ausência de permissão;
- ocultação de valores financeiros quando não autorizados;
- testes de apresentação, filtros e permissões.

**Fora do escopo:**

- criação e edição;
- ordenação configurável pela interface;
- cálculo visual avançado de vigência;
- mutações de status;
- alterações no schema.

**Critérios de aceite:**

- contratos são identificados prioritariamente por `nomeFantasia`;
- o campo formal `contrato` continua acessível;
- nenhum valor financeiro real é retornado ou renderizado sem `licitacoes.contratos.visualizar_valores`;
- filtros e paginação preservam estado na navegação conforme o padrão atual;
- acesso é protegido no backend.

**Dependências:** nenhuma dependência funcional de UI.

**Impacto provável:**

- rota de Contratos;
- componentes de listagem e filtros;
- consultas/DTOs de leitura, caso ainda não forneçam projeções seguras para a UI;
- testes relacionados.

**Banco:** nenhuma alteração prevista.

**Segurança:** garantir redaction backend, sem depender apenas de ocultação visual.

**Documentação:** sem atualização normativa prevista.

**Complexidade:** média.

**Granularidade:** adequada.

---

## LIC-003 — Implementar visualização da configuração global de vigência

**Objetivo:** permitir a consulta das faixas globais de vigência em modo somente leitura.

**Escopo:**

- drawer lateral previsto na especificação;
- listagem ordenada das faixas ativas e, quando aplicável, inativas;
- limites, rótulos, cores e ordem;
- estados de carregamento, vazio e erro;
- acesso conforme permissão de visualização;
- indicação clara quando não houver configuração válida;
- testes de leitura e permissões.

**Fora do escopo:**

- criar, editar, inativar ou reordenar faixas;
- seed de faixas iniciais;
- cálculo de classificação dos contratos.

**Critérios de aceite:**

- configuração existente é exibida na ordem persistida;
- ausência de configuração válida não é apresentada como estado operacional normal;
- usuários sem autorização não recebem os dados;
- componente pode ser evoluído pela LIC-011 sem duplicar a estrutura de leitura.

**Dependências:** LIC-002 para integração com a navegação principal de Contratos.

**Impacto provável:**

- componentes de configuração;
- consultas server-side;
- testes de interface.

**Banco:** nenhuma alteração prevista.

**Segurança:** autorização server-side obrigatória.

**Documentação:** sem atualização normativa prevista.

**Complexidade:** baixa.

**Granularidade:** adequada.

---

## LIC-004 — Integrar classificação e filtros derivados de vigência

**Objetivo:** integrar à listagem, à apresentação e aos filtros de Contratos os resultados da classificação e das regras de vigência já existentes no domínio.

**Escopo:**

- consumo dos resultados produzidos pelas regras de vigência existentes no domínio;
- uso da configuração global válida;
- indicador visual da faixa na listagem e na apresentação do Contrato;
- filtros por faixa ou situação previstos na especificação;
- tratamento visual dos resultados em datas-limite;
- estado explícito para inconsistência de configuração;
- testes da integração com os resultados de fronteira, ordenação das faixas e classificação fornecidos pelo domínio.

**Fora do escopo:**

- recriar, duplicar ou recalcular na UI as regras de classificação e vigência;
- CRUD das faixas;
- alteração das regras existentes de vigência;
- persistência redundante da classificação no Contrato.

**Critérios de aceite:**

- listagem, apresentação e filtros consomem a classificação derivada pelo domínio a partir da vigência e da configuração global vigente;
- limites entre faixas seguem os resultados das regras de domínio já implementadas;
- filtros e indicadores usam o mesmo resultado de domínio, sem implementação paralela na UI;
- nenhuma regra de classificação ou cálculo de vigência é recriada ou duplicada na camada visual;
- configuração inválida ou incompleta não produz apresentação ou filtro silenciosamente incorreto.

**Dependências:** LIC-002 e LIC-011.

**Impacto provável:**

- listagem e apresentação de Contratos;
- filtros;
- integração com classificação e cálculo de vigência existentes;
- testes de integração e interface.

**Banco:** nenhuma alteração prevista.

**Segurança:** preservar filtros e projeções autorizadas pelo backend.

**Documentação:** atualizar somente se houver divergência entre contrato técnico e regra normativa.

**Complexidade:** média.

**Granularidade:** adequada.

---

## LIC-005 — Implementar detalhes do Contrato

**Objetivo:** disponibilizar a visão consolidada de um Contrato.

**Escopo:**

- cabeçalho com `nomeFantasia`;
- identificação formal `contrato`;
- Cliente, datas, status, vigência e demais informações previstas;
- ações autorizadas;
- apresentação condicional dos campos financeiros;
- estados de carregamento, erro e ausência de permissão;
- integração com classificação de vigência;
- testes de projeção e permissões.

**Fora do escopo:**

- formulários de criação e edição;
- auditoria detalhada;
- mutações de status;
- novas informações não previstas no domínio atual.

**Critérios de aceite:**

- `nomeFantasia` é o rótulo principal;
- os quatro campos financeiros protegidos somente contêm valores reais quando o usuário possui `licitacoes.contratos.visualizar_valores`;
- a redaction ocorre antes do retorno ao cliente;
- ações disponíveis refletem as permissões do usuário;
- classificação de vigência é consistente com a listagem.

**Dependências:** LIC-002 e LIC-004.

**Impacto provável:**

- rota de detalhes;
- componentes de visualização;
- DTOs/projeções seguras;
- testes relacionados.

**Banco:** nenhuma alteração prevista.

**Segurança:** revisão obrigatória da projeção financeira backend.

**Documentação:** sem atualização normativa prevista.

**Complexidade:** média.

**Granularidade:** adequada.

---

## LIC-006 — Implementar criação de Contratos

**Objetivo:** permitir a criação de Contratos respeitando configuração de vigência, permissões e regras de domínio existentes.

**Escopo:**

- formulário de criação;
- seleção de Cliente;
- campos formais, operacionais, financeiros e de vigência previstos;
- `nomeFantasia` obrigatório;
- validações de domínio e mensagens de erro;
- verificação de configuração global válida;
- direcionamento para configuração quando o usuário puder editá-la;
- bloqueio informativo quando o usuário não puder configurá-la;
- rejeição backend quando não houver configuração válida;
- testes de sucesso, validações, permissões e ausência de configuração.

**Fora do escopo:**

- criação automática de faixas;
- seed de configuração;
- alteração das regras de código, vigência ou unicidade;
- criação simultânea de Cliente.

**Critérios de aceite:**

- criação exige simultaneamente `licitacoes.contratos.criar` e `licitacoes.contratos.editar_valor`;
- backend rejeita criação sem configuração global válida;
- usuário com `licitacoes.configuracoes_vigencia.editar` é direcionado ao fluxo de configuração quando necessário;
- usuário sem essa permissão recebe bloqueio informativo, sem tentativa de contorno;
- `nomeFantasia` é obrigatório e não possui unicidade;
- criação e auditoria permanecem consistentes;
- testes cobrem todas as combinações relevantes de permissão.

**Dependências:** LIC-001, LIC-002 e LIC-011.

**Impacto provável:**

- formulário e rota de criação;
- seleção de Clientes;
- action/service de criação para validar configuração e combinação de permissões;
- testes de integração e interface.

**Banco:** nenhuma alteração prevista.

**Segurança:** autorização composta e validação da configuração devem ocorrer no backend.

**Documentação:** atualizar documentação técnica se o contrato da action precisar ser formalizado.

**Complexidade:** alta.

**Granularidade:** adequada.

---

## LIC-007 — Implementar edição de Contratos

**Objetivo:** permitir a edição dos dados autorizados de um Contrato.

**Escopo:**

- formulário preenchido com dados atuais;
- edição dos campos permitidos;
- tratamento diferenciado dos campos financeiros protegidos;
- mensagens de validação e conflito;
- testes das combinações de permissões;
- preservação das regras existentes de vigência e status.

**Fora do escopo:**

- inativação e reativação;
- mudança de regras de domínio;
- edição da configuração global de vigência.

**Critérios de aceite:**

- campos não financeiros exigem `licitacoes.contratos.editar`;
- alteração de qualquer campo financeiro protegido exige simultaneamente `licitacoes.contratos.editar` e `licitacoes.contratos.editar_valor`;
- valores reais somente são retornados com `licitacoes.contratos.visualizar_valores`;
- possuir permissão de edição financeira não concede automaticamente permissão de visualização;
- manipulação do payload não permite alterar campos financeiros sem a combinação exigida;
- mutação e auditoria permanecem consistentes.

**Dependências:** LIC-005 e LIC-006.

**Impacto provável:**

- formulário e rota de edição;
- action/service de atualização;
- projeções financeiras;
- testes de integração e interface.

**Banco:** nenhuma alteração prevista.

**Segurança:** testes negativos para payloads financeiros são obrigatórios.

**Documentação:** sem atualização normativa prevista.

**Complexidade:** alta.

**Granularidade:** adequada.

---

## LIC-008 — Implementar inativação e reativação de Contratos

**Objetivo:** disponibilizar as transições de status já previstas no domínio.

**Escopo:**

- ações contextuais na listagem e nos detalhes;
- confirmação explícita;
- feedback de sucesso e erro;
- atualização da interface após a mutação;
- testes de autorização e estados inválidos.

**Fora do escopo:**

- exclusão definitiva;
- novas transições de status;
- alteração das regras de permissões existentes.

**Critérios de aceite:**

- inativação exige `licitacoes.contratos.inativar`;
- reativação exige `licitacoes.contratos.reativar`;
- ações são verificadas no backend;
- transições inválidas são rejeitadas;
- mutação e auditoria permanecem consistentes;
- a interface atualiza o status sem exibir dados financeiros indevidos.

**Dependências:** LIC-002 e LIC-006.

**Impacto provável:**

- ações da listagem e dos detalhes;
- diálogos de confirmação;
- testes de integração e interface.

**Banco:** nenhuma alteração prevista.

**Segurança:** autorização específica por transição.

**Documentação:** nenhuma atualização normativa prevista.

**Complexidade:** baixa.

**Granularidade:** adequada.

**Permissões verificadas no estado atual:**

- catálogo e seed: `prisma/seed-core.ts`;
- catálogo documental: `docs/modulos/admin/CATALOGO_DE_PERMISSOES.md`;
- seed declarativo: `docs/modelos/seed-perfis-v1.json`;
- documentação normativa de Licitações: `docs/modulos/licitacoes/PERMISSOES.md`.

---

## LIC-009 — Implementar visualização da auditoria de Licitações

**Objetivo:** disponibilizar a consulta dos eventos de auditoria do módulo com proteção financeira backend.

**Escopo:**

- página própria de Auditoria;
- filtros suportados;
- visualização dos detalhes do evento;
- representação de valores anteriores e posteriores;
- redaction financeira no backend;
- estados de carregamento, vazio, erro e ausência de permissão;
- testes de autorização, redaction e eventos reais.

**Fora do escopo:**

- alterar o mecanismo transversal de auditoria;
- criar novas regras de retenção;
- disponibilizar edição ou exclusão de eventos;
- conceder acesso financeiro por inferência da permissão de auditoria.

**Critérios de aceite:**

- acesso à auditoria exige `auditoria.visualizar_licitacoes`;
- essa permissão isolada não retorna valores financeiros reais;
- valores financeiros em payloads, diffs ou snapshots somente são retornados quando o usuário também possui `licitacoes.contratos.visualizar_valores`;
- redaction ocorre no backend;
- campos não financeiros permanecem úteis para investigação;
- testes cobrem usuários com nenhuma, uma ou ambas as permissões.

**Dependências:**

- a estrutura de consulta, filtros, autorização e redaction pode ser iniciada independentemente das mutações;
- a validação final com eventos reais de Clientes depende da LIC-001;
- a validação final com eventos reais de Contratos depende das LIC-006, LIC-007 e LIC-008;
- a validação de eventos reais da configuração global depende da LIC-011.

**Impacto provável:**

- rota e componentes de auditoria;
- query/projeção backend com sanitização;
- testes unitários e de integração.

**Banco:** nenhuma alteração prevista.

**Segurança:** revisão obrigatória; dados financeiros não podem chegar ao cliente para posterior ocultação.

**Documentação:** atualizar exemplos técnicos somente se necessário, sem duplicar a regra normativa.

**Complexidade:** alta.

**Granularidade:** adequada.

---

## LIC-010 — Implementar navegação de Licitações orientada por permissões

**Objetivo:** integrar as páginas do módulo à navegação existente sem apresentar acessos indisponíveis.

**Escopo:**

- entradas de navegação para Clientes, Contratos e Auditoria;
- visibilidade condicionada às permissões existentes;
- preservação da proteção server-side nas rotas;
- comportamento responsivo;
- testes das combinações principais de acesso.

**Fora do escopo:**

- redesign da navegação global;
- novo sistema de menus;
- alteração do catálogo de permissões.

**Critérios de aceite:**

- somente destinos autorizados são apresentados;
- ocultar uma entrada não substitui a autorização da rota;
- acesso direto sem permissão continua bloqueado;
- navegação segue os padrões visuais e responsivos atuais.

**Dependências:** LIC-001, LIC-002 e estrutura funcional da LIC-009.

**Impacto provável:**

- navegação do módulo;
- guards e testes de acesso.

**Banco:** nenhuma alteração prevista.

**Segurança:** manter autorização server-side independente da navegação.

**Documentação:** sem atualização normativa prevista.

**Complexidade:** baixa.

**Granularidade:** adequada.

---

## LIC-011 — Implementar gestão da configuração global de vigência

**Objetivo:** permitir que usuários autorizados criem e mantenham, em drawer lateral, a configuração global necessária à operação dos Contratos.

**Escopo:**

- drawer lateral de configuração de vigência;
- criação de faixas;
- edição de limites, rótulos, cores e demais campos existentes;
- inativação de faixas;
- reordenação;
- validação da configuração como conjunto;
- estados vazio, inválido e válido;
- integração com o fluxo de criação de Contratos;
- auditoria transacional das mutações;
- testes de domínio, autorização e concorrência aplicável.

**Fora do escopo:**

- página independente para configuração de vigência;
- seed obrigatório;
- criação automática de configuração;
- novas permissões;
- mudanças na regra matemática de vigência;
- configuração específica por Contrato.

**Critérios de aceite:**

- a gestão da configuração ocorre exclusivamente no drawer lateral previsto pela especificação;
- todas as mutações exigem `licitacoes.configuracoes_vigencia.editar`;
- usuários com apenas acesso de leitura não conseguem mutar a configuração;
- faixas podem ser criadas, editadas, inativadas e reordenadas;
- backend valida o conjunto antes de aceitar uma configuração operacional;
- não é obrigatório existir configuração inicial via seed;
- mutações e auditoria permanecem consistentes;
- após existir configuração válida, a LIC-006 pode liberar a criação de Contratos;
- testes cobrem ausência de configuração, configuração inválida, configuração válida e falta de permissão.

**Dependências:** LIC-003.

**Impacto provável:**

- drawer lateral de configuração;
- formulários e ordenação das faixas;
- actions/services/repositories existentes de vigência;
- testes de integração e interface.

**Banco:** nenhuma alteração prevista.

**Segurança:** autorização backend única para as quatro operações; validar payload completo e consistência transacional.

**Documentação:** normativa já consolidada; atualizar apenas contratos técnicos afetados pela implementação.

**Complexidade:** alta.

**Granularidade:** adequada.

---

## Sequência recomendada

1. Iniciar LIC-001, LIC-002 e a estrutura independente da LIC-009 em paralelo.
2. Após LIC-002, executar LIC-003.
3. Após LIC-003, executar LIC-011.
4. Com LIC-011 concluída:
   - iniciar LIC-004;
   - liberar LIC-006 quando LIC-001 e LIC-002 também estiverem concluídas.
5. Após LIC-004, executar LIC-005.
6. Após LIC-005 e LIC-006, executar LIC-007.
7. Após LIC-002 e LIC-006, executar LIC-008.
8. Validar a LIC-009 com eventos reais após LIC-001, LIC-006, LIC-007, LIC-008 e LIC-011.
9. Finalizar LIC-010 quando as rotas funcionais estiverem disponíveis.

Fluxo crítico:

`LIC-002 → LIC-003 → LIC-011 → LIC-006`

A LIC-011 deve anteceder a LIC-006 porque não haverá seed obrigatório e o backend deve impedir a criação de Contratos sem configuração global válida.

## Capacidades já implementadas — não criar tasks

- domínio, schema e migrations fundamentais de Clientes e Contratos;
- `nomeFantasia` em Contratos e no consumidor atual do RH;
- catálogo e seed das permissões existentes;
- autenticação e autorização server-side;
- services e repositories fundamentais do módulo;
- modelo e mecanismo transversal de auditoria;
- classificação e regras de vigência já existentes no domínio;
- componentes compartilhados que possam ser reutilizados sem refatoração.

## Bloqueios

Nenhum bloqueio normativo pendente para este backlog.

## Riscos e pontos de atenção

- A ausência de seed torna LIC-011 requisito operacional para LIC-006.
- O ambiente precisa possuir ao menos um usuário autorizado a configurar vigência antes da criação do primeiro Contrato.
- Permissões financeiras compostas devem ser verificadas no backend, inclusive contra payloads manipulados.
- Ocultação visual não substitui redaction nos DTOs, responses e eventos de auditoria.
- Permissão para editar valores não implica permissão para visualizá-los.
- RLS não substitui a autorização da aplicação.
- A ativação da interface em ambientes compartilhados deve respeitar o estado real das migrations autorizadas.
- O arquivo `docs/modulos/licitacoes/INTERFACE_E_FLUXOS.MD` deve ser incluído no versionamento junto à documentação normativa atualizada.

**Estado:** BACKLOG DRAFT — aguardando aprovação humana.
