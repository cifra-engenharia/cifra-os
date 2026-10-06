# Configurações administrativas tipadas

## Responsabilidade

O framework central permite que módulos publiquem configurações oficiais,
consultem o valor efetivo e ofereçam edição administrativa sem permitir a
criação livre de chaves pela interface.

As definições ficam exclusivamente no código. Cada definição informa:

```text
chave
nome
descrição
tipo
valor padrão
validação e limites
módulo proprietário
permissão de alteração
momento de aplicação
```

Os tipos inicialmente aceitos são `BOOLEAN`, `INTEGER`, `DECIMAL`, `STRING`,
`ENUM` e `DATE`. Decimais são representados por string com ponto para evitar
perda de precisão. Datas usam o formato civil `YYYY-MM-DD`.

## Catálogo e persistência

O catálogo oficial vive em
`src/modules/admin/configuracoes/configuracoes.catalog.ts`. Módulos futuros
adicionam suas definições a esse catálogo e não inserem definições diretamente
no banco.

A tabela `configuracoes` persiste somente valores que substituem o padrão:

```text
id
chave única
valor JSON escalar
versao
created_at
updated_at
```

Quando não existe registro para uma chave, o consumidor recebe o valor padrão
declarado no código. Registros cuja chave não pertence ao catálogo não são
expostos nem consumidos pelo framework.

## Leitura e consumo

A página privada `/administracao/configuracoes` e o endpoint
`GET /api/administracao/configuracoes` exigem
`admin.configuracoes.visualizar`. A resposta usa `private, no-store`; o cache
efêmero permanece no TanStack Query da sessão atual.

Consumidores internos usam o service diretamente. O valor persistido é
revalidado contra a definição antes de ser entregue. Um valor incompatível é
tratado como configuração inválida, sem fallback silencioso para o padrão.

## Escrita e autorização

O fluxo de escrita é:

```text
Server Action
→ autorização de visualização
→ resolução da definição oficial
→ autorização pela permissão da definição
→ validação do tipo e dos limites
→ service
→ repository
→ transação com valor e auditoria
```

A primeira alteração cria a sobrescrita. Alterações posteriores usam
concorrência otimista por `versao`. Um advisory lock por chave serializa a
primeira criação e evita duas sobrescritas concorrentes para a mesma definição.

A auditoria registra módulo `ADMIN`, entidade `CONFIGURACAO`, ação `CRIACAO` ou
`ATUALIZACAO`, valor anterior, valor novo, responsável, `request_id` e versão.
Valores secretos não fazem parte deste framework nesta etapa; o tratamento de
secrets pertence ao ciclo administrativo específico.

## Política de segurança

O catálogo publica seis configurações protegidas por
`admin.configuracoes.seguranca`:

| Parâmetro | Padrão | Limites/opções | Aplicação |
| --- | ---: | --- | --- |
| Validade da senha temporária | 30 minutos | 5 a 120 | próxima emissão |
| Tentativas da senha temporária | 3 | 1 a 5 | imediata |
| Timeout por inatividade | 240 minutos | 30 a 480 | nova sessão |
| Duração máxima da sessão | 8 horas | 1 a 24 | nova sessão |
| Tamanho mínimo da senha | 8 caracteres | 8 a 32 | criação ou alteração de senha |
| Complexidade da senha | somente comprimento | opções oficiais do catálogo | criação ou alteração de senha |

A duração máxima não pode ser menor que o timeout por inatividade. Essa
invariante é validada dentro da mesma transação, depois de locks ordenados nas
duas chaves, para impedir combinações concorrentes inconsistentes.

Todas as alterações dessas definições exigem confirmação explícita no backend
e geram auditoria de criticidade `ALTA`. A auditoria contém somente a chave e os
valores da configuração; senha, token e conteúdo de sessão não são registrados.

## Banco de dados

As migrations `0007_configuracoes_tipadas` e `0008_configuracoes_rls` criam a
tabela, habilitam RLS sem policies amplas e adicionam constraints para:

- chave não vazia e única;
- valor JSON limitado a boolean, número ou string;
- versão positiva.

A migration `0009_configuracoes_seguranca` adiciona a criticidade da auditoria e
a tabela `sessoes_aplicacao`, também com RLS sem policies amplas. Ela preserva
auditorias existentes como `NORMAL` e valida no banco os limites combinados da
política capturada pela sessão.

As migrations foram aplicadas no schema `test`. A aplicação em `public`
continua dependente do procedimento operacional de migrations do projeto.
