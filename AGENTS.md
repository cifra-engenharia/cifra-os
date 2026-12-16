# AGENTS.md — CIFRA OS

## Contexto da tarefa

O pedido do usuário e, quando necessário, o plano aprovado definem a entrega. Trabalhe a partir da conversa. Referências antigas a cards em documentos técnicos são históricas para fins de acompanhamento.

Comece pelo [índice da documentação](docs/README.md) e pelo README do módulo afetado. Consulte apenas o material necessário. Confira o estado técnico no código, no schema Prisma e nas migrations. Quando uma regra estiver em aberto, consulte as [decisões pendentes](docs/DECISOES_PENDENTES.md) e leve a decisão ao usuário. Informe achados fora do escopo em separado.

## Quando agir e quando pedir aprovação

- Correção ou funcionalidade pequena, com pedido claro: investigue, implemente e teste localmente.
- Se a tarefa exigir decisão de negócio, alteração de permissões ou mudança no banco, investigue, explique a mudança e aguarde aprovação explícita antes de editar. Isso vale também se a necessidade surgir durante a implementação.
- Se a entrega envolver vários módulos ou precisar de etapas, salve o plano em `.codex/plan/AAAA-MM-DD-descricao-curta.md`. Descreva objetivo, etapas, critérios de aceite verificáveis e validações. Envie o link e aguarde aprovação antes de implementar.
- Revise o mesmo arquivo quando o plano mudar. Após concluir implementação e validações, remova somente o plano daquela tarefa e informe a remoção.

## Convenções do projeto

- Siga a [arquitetura](docs/ARQUITETURA.md) do monólito modular Next.js com Supabase e Prisma. RH controla funcionários e vínculos, Admin controla usuários, GTI controla portais, perfis e permissões, e Licitações controla clientes, contratos e vigência. Reutilize as entidades do módulo responsável.
- Valide autenticação e autorização no servidor. Use RLS (controle de acesso por linha) como proteção adicional. Mantenha regras de negócio nos services e persistência nos repositories Prisma. Preserve a consistência entre escrita e auditoria.
- Preserve os dados existentes. Evolua o schema por migrations versionadas. Mudanças arquiteturais e operações destrutivas exigem aprovação específica.
- Para interfaces, siga as [regras de design](docs/REGRAS_DE_DESIGN.md). Use o Select compartilhado para seleção e o Combobox quando houver busca.
- Atualize a documentação afetada por alterações de comportamento, segurança ou operação. Registre decisões arquiteturais permanentes em [ADRs](docs/adrs/README.md).

## Validação local

Use o [Supabase Docker local](docs/DOCKER_LOCAL.md), com schema `dev` para validação manual e `test` para integração automatizada com dados próprios.

| Alteração | Como validar |
| --- | --- |
| Regra de negócio, API, autenticação, autorização ou persistência | Comece por um teste que falhe pelo motivo esperado. Implemente, veja o teste passar e execute os testes relacionados. Use `npm test` para unitários e `npm run test:integration` para integrações. |
| Puramente visual | Execute `npm run typecheck`, `npm run lint` e a compilação local com `npm run build:dev`. Confira o fluxo no navegador em larguras de celular e computador, quando disponível. |
| Documentação ou instruções do agente | Revise a coerência das regras, confira os caminhos e confronte os comandos citados com os scripts do projeto. |

Para mudanças mistas, combine as verificações pertinentes. Consulte as [regras de testes](docs/TESTES_E_TDD.md) e o [guia de integração](docs/TESTES_DE_INTEGRACAO.md) quando aplicáveis. Se faltar o ambiente local ou houver falha, informe o impedimento e a validação pendente.

## Entrega e Git

Confira `git status`, `git diff --stat` e `git diff`. Apresente o que mudou, os comandos executados, o que passou, o que falhou e o que ficou pendente. Sugira uma mensagem de commit em inglês no formato `tipo: resumo curto`. Aguarde pedido explícito para fazer commit, enviar a branch ou abrir um pull request. Execute apenas as ações solicitadas.

## Produção exige duas aprovações

1. Apresente as evidências da validação local e aguarde a aprovação explícita dos testes pelo usuário.
2. Somente depois dessa aprovação, peça autorização específica para publicar. Identifique o destino, as mudanças, as migrations envolvidas (ou sua ausência) e a ação prevista, inclusive merge que dispare deploy. Aguarde a resposta antes de executar.

Para migrations em produção, a autorização é registrada na conversa. Use `npm run db:public:deploy -- --approved` somente após as duas aprovações e a revisão do checklist. Não solicite nem invente identificador de entrega. O Linear é dispensável. Backup é opcional e não exige pedido de dispensa. Mantenha a verificação de recuperação e a autorização específica para operações destrutivas.

Siga o [guia de ambientes](docs/AMBIENTES.md) e o [checklist de migrations](docs/modelos/CHECKLIST_APLICACAO_MIGRATIONS.md). Compare todas as migrations pendentes com o escopo autorizado. Se houver alguma fora dele, interrompa a aplicação. Proteja dados e credenciais de teste, confira o resultado no destino autorizado e registre as evidências.
