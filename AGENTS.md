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

### GTI
`docs/modulos/gti/README.md`

### Administrador
`docs/modulos/admin/README.md`

Fronteiras:

- RH controla funcionários e vínculos;
- Admin controla usuários e sua situação, com atalho para atribuir perfis no GTI;
- GTI controla portais, perfis, suas permissões e atribuições;
- Licitações controla clientes, contratos e vigência;
- módulos não duplicam entidades de outros módulos.

## Regras transversais

- desenvolvimento e validação manual: Supabase Docker local, schema `dev`;
- integração automatizada: mesmo Docker, schema `test`, dados próprios;
- antes da aprovação dos testes e da autorização específica de aplicação,
  não aplicar migrations no `public` compartilhado nem publicar em produção;
- após essas duas aprovações, a finalização inclui aplicar somente as migrations
  autorizadas no destino `public`, conferir resultado e registrar evidências
  antes de Finished;
- aprovação não cobre migrations de outras issues nem operações destrutivas;
- seguir `docs/AMBIENTES.md` e o checklist de migrations; nunca copiar dados ou
  credenciais de teste para o ambiente compartilhado.

- autenticação e autorização são obrigatórias no backend;
- RLS não substitui autorização da aplicação;
- regras de negócio ficam em services;
- persistência passa por repositories Prisma;
- escrita e auditoria devem permanecer consistentes;
- não usar `db push` como substituto de migration;
- preservar dados existentes por padrão.

## Validação local e autorização de produção

Fluxo obrigatório para toda feature e correção (fix), inclusive tarefas avulsas:

1. Implementar e validar o comportamento no ambiente de desenvolvimento com
   Supabase Docker local, schema `dev`. Executar integrações automatizadas no
   schema `test` do mesmo Docker, com dados próprios, preservando os dados manuais.
2. Apresentar os resultados reais dos testes, evidências da validação local,
   falhas e pendências ao usuário. Não usar produção como ambiente de teste.
3. Aguardar a aprovação explícita do usuário sobre os testes locais.
4. Somente depois dessa aprovação, perguntar se o usuário autoriza aplicar em
   produção, identificando o destino, as alterações e as migrations envolvidas.
5. Aguardar essa autorização específica antes de executar qualquer aplicação em
   produção, inclusive deploy, migrations ou merge que dispare deploy automático.

Aprovar o plano, a implementação ou os testes não autoriza automaticamente
aplicar em produção. Não antecipar nem juntar o pedido de aplicação em produção
ao pedido de aprovação dos testes. Se o Docker estiver indisponível ou houver
falha de validação pendente, informar o impedimento; não substituir a validação
local por testes em produção.

Preparação e comandos: `docs/DOCKER_LOCAL.md` e `docs/AMBIENTES.md`.

## Interface

- Antes de criar ou alterar interfaces, siga [as regras de design](docs/REGRAS_DE_DESIGN.md).

- Em interfaces novas ou alteradas, use os componentes shadcn compartilhados em `src/components/ui` para campos de seleção, como `Select` (`src/components/ui/select.tsx`), em vez de `<select>` nativo. Use `Combobox` (`src/components/ui/combobox.tsx`) quando a seleção também precisar de busca.

## TDD

Para regras de negócio, APIs, autenticação, autorização e persistência, use testes unitários ou de integração e siga o ciclo de TDD (desenvolvimento guiado por testes):

1. teste falha;
2. implementar o mínimo;
3. teste passa;
4. refatorar dentro do escopo;
5. executar testes relacionados.

Detalhes:
- `docs/TESTES_E_TDD.md`
- `docs/TESTES_DE_INTEGRACAO.md`

Mudanças puramente visuais dispensam a etapa inicial de teste falhando. Execute typecheck, lint e build e valide o fluxo afetado no navegador em larguras estreita e larga, quando disponível.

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

## Ciclo de vida dos planos

- Todo plano finalizado deve ser salvo em `.codex/plan/`, em Markdown, antes da implementação.
- Nomear o arquivo como `<ID-DA-ISSUE>-<descricao-curta>.md`. Para tarefas sem issue, usar `<AAAA-MM-DD>-<descricao-curta>.md`.
- Revisões do mesmo plano devem atualizar o arquivo existente.
- Manter o plano enquanto houver implementação, testes obrigatórios ou correções pendentes.
- Remover somente o arquivo correspondente após concluir a implementação e suas validações, registrando a remoção no relatório de entrega.
- Não remover planos de outras tarefas nem apagar a pasta inteira.
- Decisões permanentes devem ficar na documentação apropriada antes da remoção do plano.
- Quando o modo ativo impedir escrita, apresentar o plano na conversa e salvá-lo assim que a escrita estiver permitida, antes de implementar.

## Skills

Quando existir Skill correspondente, utilize-a.

Skills do fluxo de issues do Linear:

- `plan-backlog`
- `lets-work`
- `plan-linear-issue`
- `implement-issue`
- `verify-issue-acceptance`
- `review-issue-delivery`
- `fix-review`
- `finalize-issue`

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
- alterar outro módulo por conveniência

## Linear como fonte operacional de trabalho

Utilize um tom nordestino nas respostas que irá registrar no Linear. Gírias de Pernambuco. Mas aja naturalmente

Consulte o Linear apenas quando o usuário indicar o ID ou link da issue na conversa. Nesse caso, movimente o card indicado conforme o andamento real e os critérios de cada estado. Publique comentários apenas a pedido explícito do usuário. Tarefas avulsas sem issue seguem o fluxo local.

A Issue deve representar o contrato da implementação.

Não reconstruir uma Issue utilizando:

- memória;
- histórico de conversa;
- interpretação de título;
- conhecimento anterior.

Leia a Issue correspondente antes de implementar.

A Issue deve fornecer ou referenciar, quando aplicável:

- objetivo;
- contexto;
- escopo;
- fora do escopo;
- critérios de aceite;
- regras de negócio;
- dependências;
- referências;
- observações técnicas.

Se uma Issue não puder ser localizada ou seu conteúdo essencial estiver ausente de forma que impeça implementação segura, trate como bloqueio.

---

## Estados do workflow

O workflow padrão é:

```text
Todo
→ In Progress
→ Ready for Review
→ Finished
```

`Blocked` é utilizado quando existe impedimento real.

### Todo

Significa que a Issue está apta para execução.

Uma Issue em `Todo` deve possuir informação suficiente para permitir implementação sem redefinir o requisito durante o desenvolvimento.

### In Progress

Significa que a implementação está sendo executada ativamente.

Ao iniciar trabalho em uma Issue apta:

```text
Todo → In Progress
```

### Ready for Review

Significa que:

- a implementação foi concluída;
- os critérios de aceite foram atendidos;
- as validações aplicáveis foram executadas;
- o diff foi revisado;
- a documentação necessária foi atualizada;
- a entrega está pronta para revisão humana.

`Ready for Review` NÃO significa que a Issue foi aprovada.

### Finished

Significa que:

- a revisão humana foi aprovada;
- a implementação foi integrada através de merge na branch de destino;
- a branch da Issue não é mais necessária.

Nunca utilizar `Finished` apenas porque o desenvolvimento terminou.

### Blocked

Use `Blocked` somente quando existir impedimento real que impossibilite continuar de maneira segura.

Não transforme decisões técnicas triviais em bloqueios artificiais.

---

## Uma Issue por branch

Cada Issue deve possuir sua própria branch de desenvolvimento.

Exemplos:

```text
feat/CIF-214-inativacao-fornecedor
fix/CIF-291-correcao-vigencia
refactor/CIF-315-contract-service
```

A branch deve:

- conter apenas mudanças relacionadas à Issue;
- partir da branch de destino adequada;
- permanecer isolada até revisão;
- receber correções solicitadas durante a revisão da mesma Issue.

Não misture múltiplas Issues independentes na mesma branch.

Se duas mudanças forem inseparáveis tecnicamente, isso deve estar refletido no planejamento da Issue.

---

## Ciclo de implementação da Issue

O fluxo padrão de uma Issue é:

```text
Todo
↓
ler Issue
↓
validar dependências
↓
criar branch da Issue
↓
In Progress
↓
investigar contexto necessário
↓
implementar
↓
testar
↓
revisar diff
↓
Ready for Review
```

A execução deve tratar uma única Issue por vez.

---

## Dependências entre Issues

Antes de iniciar uma Issue:

1. identifique suas dependências declaradas;
2. confirme que bloqueadores obrigatórios foram concluídos;
3. não implemente comportamento baseado em entrega ainda inexistente quando isso impedir conclusão correta.

Se uma dependência obrigatória ainda não estiver disponível:

```text
Blocked
```

Explique:

- dependência ausente;
- motivo do bloqueio;
- impacto;
- próximo passo esperado.

Não crie dependências artificiais apenas por ordem de implementação preferida.

---
