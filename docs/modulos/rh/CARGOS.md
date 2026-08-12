# RH/DP — Cargos

## Estado atual

O cadastro de Cargos está implementado na rota privada:

```text
/rh-dp/cargos
```

A tela oferece busca por nome, filtro por status, paginação de 10 registros,
criação, edição, inativação e reativação. Não existe exclusão física no fluxo da
aplicação.

## Modelo existente

A implementação usa o model `Cargo` e o enum `CategoriaCargo` já existentes no
schema Prisma. Nenhuma migration ou alteração de schema foi necessária.

Categorias aceitas:

```text
GERENCIA
DIRETORIA
COORDENACAO
SUPERVISAO
ADMINISTRATIVO
OPERACIONAL
OUTRO
```

## Regras

- nome obrigatório, com até 150 caracteres;
- espaços laterais e sequências de espaços internos são normalizados;
- a comparação de duplicidade ignora diferenças entre maiúsculas e minúsculas;
- criação e alteração concorrentes do mesmo nome usam advisory lock
  transacional;
- edição e alteração de status usam concorrência otimista pelo campo `versao`;
- inativar um cargo não altera movimentações de funcionários já registradas;
- cargos inativos não podem ser usados em novos vínculos;
- a FK existente usa `Restrict` e impede excluir cargo referenciado por
  movimentação de funcionário;
- toda escrita efetiva e sua auditoria são confirmadas na mesma transação;
- inativação e reativação não removem nem recriam o registro.

O schema atual não possui coluna normalizada nem índice único para o nome de
Cargo. Como esta entrega não autoriza nova migration, a unicidade é garantida no
fluxo oficial do service, sob transação e advisory lock. Escritas externas ao
service não recebem essa garantia e deverão ser proibidas. Uma futura alteração
de schema pode reforçar a regra no PostgreSQL.

## Permissões

A implementação usa somente o catálogo existente:

```text
rh.cargos.visualizar
rh.cargos.criar
rh.cargos.editar
rh.cargos.inativar
rh.cargos.reativar
```

Admin ativo possui acesso total pela regra transversal de autorização. Usuário
regular precisa estar ativo e possuir a permissão correspondente por meio de ao
menos um perfil ativo.

O Route Handler GET resolve as permissões atuais em cada requisição e devolve
somente as capacidades necessárias à interface. As Server Actions revalidam a
permissão específica antes de chamar o service. O proxy não carrega perfis nem
permissões.

## Organização do código

```text
src/modules/rh/cargos/
├── cargos.actions.ts
├── cargos.errors.ts
├── cargos.permissions.ts
├── cargos.queries.ts
├── cargos.repository.ts
├── cargos.schemas.ts
├── cargos.service.ts
├── runtime.ts
└── components/
```

- schemas Zod validam e normalizam entradas;
- service concentra regras e transações;
- repository concentra Prisma, locks e auditoria;
- Route Handler GET trata autorização da leitura e retorna resposta privada com
  `no-store`;
- TanStack Query mantém filtros, páginas e respostas frescas em memória;
- Server Actions tratam autorização, `request_id` e mensagens públicas e, após
  sucesso, a interface invalida as query keys afetadas;
- componentes tratam somente apresentação e interação.

## Interface

- tabela no desktop e cards no mobile;
- filtros persistidos na query string;
- filtro de status e categoria usam o componente `Select` do shadcn/Radix, com
  navegação por teclado e popup acessível;
- drawer/modal para criar e editar;
- indicadores de ativo e inativo;
- comandos exibidos conforme permissões;
- estados de carregamento, vazio e erro controlado;
- navegação de RH/DP integrada à sidebar expandida, compacta e móvel.

Ocultar comandos não substitui autorização: toda escrita é novamente validada
no servidor.

## Testes

Há testes unitários de service, Actions e interface, além de testes de integração
exclusivos no schema `test`. A integração cobre filtros, paginação, ciclo de
vida, duplicidade normalizada, vínculo por movimentação, bloqueio de exclusão,
auditoria e rollback quando a auditoria falha.

Nenhum teste do módulo usa o schema `public` ou realiza chamada ao Supabase.
