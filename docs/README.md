# Índice

## Como consultar esta documentação

Este diretório é a fonte de documentação versionada do projeto.

Use carregamento progressivo de contexto:

1. comece por este índice;
2. identifique a área relacionada à tarefa;
3. leia primeiro o `README.md` do módulo correspondente, quando existir;
4. carregue somente os documentos necessários para a alteração atual;
5. consulte ADRs apenas quando a tarefa envolver a decisão registrada;
6. consulte `STATUS_DO_PROJETO.md` para verificar o estado conhecido da implementação;
7. consulte `DECISOES_PENDENTES.md` quando a tarefa depender de uma regra ainda não fechada.

Não leia toda a pasta `docs/` sem necessidade.

### Tipos de documentação

- documentação de arquitetura, autenticação e módulos define o comportamento vigente;
- `adrs/` registra decisões arquiteturais e seus motivos;
- `STATUS_DO_PROJETO.md` registra um snapshot do estado conhecido da implementação;
- `DECISOES_PENDENTES.md` separa decisões abertas de validações operacionais;
- o pedido do usuário na conversa e, quando aplicável, o plano aprovado definem o escopo da tarefa. Consulte o [AGENTS.md do projeto](../AGENTS.md) para planejamento, validação e aprovações.
- documentos históricos preservam contexto e não são instruções de execução;
- `CHANGELOG_DOCUMENTACAO.md` registra mudanças relevantes na documentação;

Em caso de divergência entre documentação de estado e o sistema executável, valide o código, schema, migrations e ambiente correspondente e atualize a documentação.

## Estado do projeto

- [Status do projeto](STATUS_DO_PROJETO.md)
- [Decisões pendentes](DECISOES_PENDENTES.md)

## Desenvolvimento e operação

- [Ambientes e aprovações](AMBIENTES.md)
- [Docker local](DOCKER_LOCAL.md)
- [Checklist de migrations](modelos/CHECKLIST_APLICACAO_MIGRATIONS.md)
- [Testes e TDD](TESTES_E_TDD.md)
- [Testes de integração](TESTES_DE_INTEGRACAO.md)

## Arquitetura e regras transversais

- [Regras de design](REGRAS_DE_DESIGN.md)
- [Arquitetura](ARQUITETURA.md)
- [Stack tecnológica](STACK_TECNOLOGICA.md)
- [Estrutura do projeto](ESTRUTURA_DO_PROJETO.md)
- [Padrão de módulos](PADRAO_DE_MODULOS.md)
- [Supabase e RLS](SUPABASE_E_RLS.md)
- [Auditoria](AUDITORIA.md)
- [Layout autenticado e Dashboard Administrativo](DASHBOARD_E_LAYOUT_AUTENTICADO.md)
- [Mapa de usuários (tela inicial)](modulos/mapa-usuarios/README.md)

## Autenticação

- [Cadastro e login](autenticacao/CADASTRO_E_LOGIN.md)
- [Riscos e controles](autenticacao/RISCOS_E_CONTROLES.md)
- [Recuperação com senha temporária](autenticacao/RECUPERACAO_SENHA_TEMPORARIA.md)
- [Bootstrap e sessão](autenticacao/BOOTSTRAP_E_SESSAO.md)
- [Incorporação de usuários](autenticacao/INCORPORACAO_DE_USUARIOS.md)
- [Login por Server Action](autenticacao/FLUXO_LOGIN_SERVER_ACTION.md)
- [Substituição do Admin](autenticacao/SUBSTITUICAO_ADMIN.md)
- [Vínculo de cadastro e funcionário](autenticacao/VINCULO_CADASTRO_FUNCIONARIO.md)
- [Contrato de app metadata](autenticacao/APP_METADATA_FUNCIONARIO.md)

## Calendário

- [Eventos, públicos e Google Agenda](modulos/calendario/README.md)

## GTI

- [Endereços no menu geral e gestão no GTI](modulos/gti/ENDERECOS.md)

- [Gestão de portais](modulos/gti/README.md)
- [Implantação de Portais básicos](modulos/gti/IMPLANTACAO_PORTAIS_BASICOS.md)
- [Perfis e permissões no GTI](modulos/admin/PERFIS.md)

## Administrador

- [Visão geral](modulos/admin/README.md)
- [Gerenciamento de perfis](modulos/admin/PERFIS.md)
- [Matriz de perfis e permissões](modulos/admin/MATRIZ_PERFIS_PERMISSOES.md)
- [Catálogo de permissões](modulos/admin/CATALOGO_PERMISSOES.md)
- [Seed inicial](modulos/admin/SEED_PERFIS_V1.md)
- [Autorização por camada](modulos/admin/AUTORIZACAO_POR_CAMADA.md)
- [Configurações administrativas tipadas](modulos/admin/CONFIGURACOES.md)
- [Serviço criptográfico de secrets](modulos/admin/SECRETS.md)
- [Central de pendências](modulos/admin/CENTRAL_PENDENCIAS.md)
- [Reconciliação de Auth e banco](modulos/admin/RECONCILIACAO_AUTH_BANCO.md)
- [Repetição segura das operações críticas](modulos/admin/OPERACOES_CRITICAS.md)
- [Notificações internas](modulos/admin/NOTIFICACOES.md)
- [Usuário sem perfil](modulos/admin/FLUXO_USUARIO_SEM_PERFIL.md)
- [Funcionário inativo](modulos/admin/ALERTA_FUNCIONARIO_INATIVO.md)

## Licitações

- [Visão geral](modulos/licitacoes/README.md)
- [Regras de negócio](modulos/licitacoes/REGRAS_DE_NEGOCIO.md)
- [Modelo de dados](modulos/licitacoes/MODELO_DE_DADOS.md)
- [API e fluxos](modulos/licitacoes/API_E_FLUXOS.md)
- [Permissões](modulos/licitacoes/PERMISSOES.md)
- [Interface e fluxos](modulos/licitacoes/INTERFACE_E_FLUXOS.MD)

## RH/DP

- [Visão geral](modulos/rh/README.md)
- [Cargos](modulos/rh/CARGOS.md)
- [Modelagem de funcionários](modulos/rh/FUNCIONARIOS.md)
- [Permissões](modulos/rh/PERMISSOES.md)

## Escopo futuro com regras ainda abertas

- [Importação de funcionários — não implementada](modulos/rh/IMPORTACAO_FUNCIONARIOS.md)

## Decisões arquiteturais

- [Índice de ADRs](adrs/README.md)

ADRs substituídas mantêm a decisão original e apontam o contrato sucessor.

## Histórico e propostas preservadas

Estes documentos explicam a evolução do projeto. Não use seus comandos, estados
de ambientes ou modelos antigos como contrato atual. A fonte executável é
`prisma/schema.prisma`, `prisma/migrations/`, as configurações Prisma e os seeds
na raiz do projeto. Para operação, use o checklist acima.

- [Changelog documental](CHANGELOG_DOCUMENTACAO.md)
- [Bootstrap encerrado do primeiro Admin](autenticacao/BOOTSTRAP_ADMIN_INICIAL.md)
- [Backlog draft de Licitações — histórico, não operacional](modulos/licitacoes/BACKLOG_DRAFT_INTERFACE.md)
- [Modelo relacional V1](modelos/MODELO_RELACIONAL_V1.md)
- [Draft Prisma V1](modelos/schema-prisma-v1.prisma)
- [SQL complementar V1](modelos/SQL_COMPLEMENTAR_V1.sql)
- [SQL complementar proposto V2](modelos/SQL_COMPLEMENTAR_PROPOSTA_V2.sql)
- [Seed declarativo V1](modelos/seed-perfis-v1.json)
- [Revisão técnica do schema](modelos/REVISAO_TECNICA_SCHEMA_V1.md)
- [Decisões bloqueadoras encerradas](modelos/DECISOES_BLOQUEADORAS_SCHEMA.md)
- [Plano de migrations V1](modelos/PLANO_MIGRACOES_V1.md)
- [Plano de seeds V1](modelos/PLANO_SEEDS_V1.md)
- [Proposta de configuração Prisma 7](modelos/PRISMA_V7_E_CONFIGURACAO.md)
- [Arquivo da configuração proposta](modelos/prisma.config.v7.proposta.ts)
- [Snapshot da implementação Prisma V1](modelos/IMPLEMENTACAO_PRISMA_V1.md)
- [Referências da revisão V11](modelos/REFERENCIAS_OFICIAIS_V11.md)
