# AGENTS.md — CIFRA OS

## Regra principal

Não transforme hipótese ou decisão pendente em requisito aprovado.

Implemente somente o que estiver confirmado e dentro do escopo da tarefa.

Problemas encontrados fora do escopo devem ser reportados, não corrigidos automaticamente.

## Descoberta de contexto

Antes de alterar código:

1. leia este arquivo;
2. consulte `docs/README.md`;
3. identifique o módulo afetado;
4. leia apenas a documentação relacionada;
5. consulte ADRs somente quando necessário;
6. verifique `docs/DECISOES_PENDENTES.md` quando a tarefa depender de regra não fechada.

Não leia todo o repositório ou toda a documentação sem necessidade.

## Fontes da verdade

- código, schema e migrations: estado técnico real;
- `docs/`: regras e arquitetura vigentes;
- `docs/adrs/`: decisões arquiteturais;
- `docs/STATUS_DO_PROJETO.md`: snapshot do que está implementado;
- `docs/DECISOES_PENDENTES.md`: questões ainda não aprovadas.

Decisão pendente nunca orienta implementação definitiva.

## Arquitetura

O sistema é:

- Next.js full stack;
- monólito modular;
- repositório único;
- Supabase PostgreSQL/Auth;
- Prisma;
- autorização server-side.

Não introduzir DDD, CQRS, microserviços ou novas camadas arquiteturais sem decisão aprovada.

Detalhes:
`docs/ARQUITETURA.md`

## Módulos

### Licitações
`docs/modulos/licitacoes/README.md`

### RH/DP
`docs/modulos/rh/README.md`

### Administrador
`docs/modulos/admin/README.md`

Fronteiras:

- RH controla funcionários e vínculos;
- Admin controla usuários, perfis e permissões;
- Licitações controla clientes, contratos e vigência;
- módulos não duplicam entidades de outros módulos.

## Regras transversais

- autenticação e autorização são obrigatórias no backend;
- RLS não substitui autorização da aplicação;
- regras de negócio ficam em services;
- persistência passa por repositories Prisma;
- escrita e auditoria devem permanecer consistentes;
- não usar `db push` como substituto de migration;
- preservar dados existentes por padrão.

## TDD

O projeto utiliza TDD:

1. teste falha;
2. implementar o mínimo;
3. teste passa;
4. refatorar dentro do escopo;
5. executar testes relacionados.

Detalhes:
- `docs/TESTES_E_TDD.md`
- `docs/TESTES_DE_INTEGRACAO.md`

## Controle de escopo

Não realizar sem necessidade direta:

- refatoração oportunista;
- reorganização de pastas;
- atualização de dependências;
- redesign;
- limpeza geral;
- alteração de outro módulo;
- mudança arquitetural;
- abstração para necessidade futura.

## Documentação

Mudanças relevantes em:

- arquitetura;
- segurança;
- autenticação;
- banco;
- regra de negócio;
- fluxo operacional;

devem atualizar a documentação correspondente no mesmo ciclo.

Decisão arquitetural permanente deve criar ou atualizar ADR.

Não duplicar informação já documentada.

## Skills

Quando existir Skill correspondente, utilize-a.

Workflows esperados:

- `plan-backlog`
- `implement-feature`
- `bug-fix`
- `database-change`
- `security-review`
- `code-review`

Skills definem como executar processos.
`docs/` define como o sistema funciona.

## Conclusão da tarefa

Antes de considerar a tarefa pronta:

- critérios de aceite atendidos;
- testes relacionados executados;
- lint/typecheck/build quando aplicável;
- `git status`;
- `git diff --stat`;
- `git diff`;
- revisão de segurança quando aplicável;
- documentação atualizada quando necessário.

Todos os arquivos alterados devem ter relação direta com a tarefa.

## Proibições

Sem decisão aprovada, não:

- mudar stack ou arquitetura;
- liberar acesso amplo;
- contornar autorização backend;
- criar policy ampla;
- executar operação destrutiva;
- transformar decisão pendente em requisito;
- recriar mecanismo temporário encerrado;
- alterar outro módulo por conveniência.