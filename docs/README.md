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
- `DECISOES_PENDENTES.md` contém questões ainda não aprovadas;
- `CHANGELOG_DOCUMENTACAO.md` registra mudanças relevantes na documentação;

Em caso de divergência entre documentação de estado e o sistema executável, valide o código, schema, migrations e ambiente correspondente e atualize a documentação.

## Estado do projeto

- [Status do projeto](STATUS_DO_PROJETO.md)
- [Decisões pendentes](DECISOES_PENDENTES.md)
- [Changelog](CHANGELOG_DOCUMENTACAO.md)

## Arquitetura

- [Regras de design](REGRAS_DE_DESIGN.md)

- [Arquitetura](ARQUITETURA.md)
- [Stack tecnológica](STACK_TECNOLOGICA.md)
- [Estrutura do projeto](ESTRUTURA_DO_PROJETO.md)
- [Padrão de módulos](PADRAO_DE_MODULOS.md)
- [Testes e TDD](TESTES_E_TDD.md)
- [Testes de integração](TESTES_DE_INTEGRACAO.md)
- [Ambientes e aplicação após aprovação](AMBIENTES.md)
- [Docker local: preparação e contas de desenvolvimento](DOCKER_LOCAL.md)
- [Supabase e RLS](SUPABASE_E_RLS.md)
- [Auditoria](AUDITORIA.md)
- [Dashboard e layout autenticado](DASHBOARD_E_LAYOUT_AUTENTICADO.md)

## Autenticação

- [Registro histórico do primeiro Admin](autenticacao/BOOTSTRAP_ADMIN_INICIAL.md)
- [Cadastro e login](autenticacao/CADASTRO_E_LOGIN.md)
- [Riscos e controles](autenticacao/RISCOS_E_CONTROLES.md)
- [Recuperação com senha temporária](autenticacao/RECUPERACAO_SENHA_TEMPORARIA.md)
- [Bootstrap e sessão](autenticacao/BOOTSTRAP_E_SESSAO.md)
- [Login por Server Action](autenticacao/FLUXO_LOGIN_SERVER_ACTION.md)
- [Substituição do Admin](autenticacao/SUBSTITUICAO_ADMIN.md)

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
- [Modelagem de funcionários](modulos/rh/FUNCIONARIOS.md)
- [Permissões](modulos/rh/PERMISSOES.md)
- [Importação de funcionários](modulos/rh/IMPORTACAO_FUNCIONARIOS.md)

## Modelos

- [Modelo relacional V1](modelos/MODELO_RELACIONAL_V1.md)
- [Draft Prisma V1](modelos/schema-prisma-v1.prisma)
- [SQL complementar V1](modelos/SQL_COMPLEMENTAR_V1.sql)
- [Seed declarativo](modelos/seed-perfis-v1.json)

## ADRs

- [Índice de ADRs](adrs/README.md)

## Revisão do schema

- [Revisão técnica](modelos/REVISAO_TECNICA_SCHEMA_V1.md)
- [Decisões bloqueadoras](modelos/DECISOES_BLOQUEADORAS_SCHEMA.md)
- [Plano de migrations](modelos/PLANO_MIGRACOES_V1.md)
- [Plano de seeds](modelos/PLANO_SEEDS_V1.md)
- [Prisma 7 e configuração](modelos/PRISMA_V7_E_CONFIGURACAO.md)
- [Vínculo de cadastro e funcionário](autenticacao/VINCULO_CADASTRO_FUNCIONARIO.md)

## Implementação Prisma V1

- [Implementação Prisma V1](modelos/IMPLEMENTACAO_PRISMA_V1.md)
- [Contrato de app metadata](autenticacao/APP_METADATA_FUNCIONARIO.md)
- [Checklist de aplicação](modelos/CHECKLIST_APLICACAO_MIGRATIONS.md)
