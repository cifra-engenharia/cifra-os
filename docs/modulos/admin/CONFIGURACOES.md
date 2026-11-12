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

## Notificações — DAN-55

A categoria **Notificações** apresenta a matriz obrigatória e a configuração
`admin.notificacoes.rh.destinatarios_email`, tipo `STRING`, padrão vazio e limite
de 10.000 caracteres. Aceita endereços por linha ou ponto e vírgula, normaliza
caixa/espaços e remove duplicados, persistindo um endereço por linha. O domínio
deve ser exatamente `cifraengenharia.com.br`; não exige conta no ERP.

A definição declara `somenteAdmin: true`. O service exige `requireAdmin` com o
mesmo executor da escrita, inclusive pela ação genérica, além das permissões já
exigidas por ela. A consulta continua em `admin.configuracoes.visualizar`; a API
calcula `editavel` considerando a restrição e a interface usa campo multilinha.
As demais definições preservam suas permissões. A escrita reutiliza versão,
advisory lock e auditoria transacional do framework.

A alteração vale na próxima ocorrência e nunca muda destinatários congelados.
Lista vazia não impede o aviso ERP nem a pendência de avaliação; a ocorrência
registra a ausência de e-mails. Os canais obrigatórios não são configuráveis
como desativados. Veja o [catálogo de eventos](NOTIFICACOES.md#catálogo-de-eventos--adm-029--dan-55).

## Auditoria — DAN-51

A categoria **Auditoria** salva a política de retenção. A aplicação temporal e
retroativa é calculada na leitura pelo serviço da DAN-44, implementado localmente.
Consulta exige
`admin.configuracoes.visualizar`; escrita exige também
`admin.configuracoes.editar`, com executor obtido da sessão no serviço.

O catálogo contém `admin.auditoria.retencao.meses` (INTEGER, padrão `0`,
indefinido) e `admin.auditoria.retencao.alcance` (ENUM, padrão `NOVOS_REGISTROS`,
alternativa `RETROATIVO`). O formulário oferece indefinido, 1/2/5/10 anos e
personalizado de 1 a 120 meses inteiros. Zero só representa a opção indefinida;
é rejeitado como prazo personalizado. Cada edição começa com novos registros,
independentemente do último alcance salvo. Retroatividade exige confirmação
booleana explícita; mudar prazo, meses ou alcance limpa essa confirmação.

`AuditoriaPolicyService.update` valida as duas versões, adquire locks ordenados
nas duas chaves e grava configurações e auditorias em uma transação. As duas
versões avançam em cada salvamento, inclusive quando valores não mudam, para
preservar a decisão e uma eventual solicitação retroativa repetida. A ação e o
serviço genéricos rejeitam edição isolada dessas chaves.

Consumidores internos usam `createConfiguracaoRuntime().auditoria.read()` no
servidor. Uma consulta retorna `{ meses, alcance, versaoPrazo, versaoAlcance }`
consistente e revalidado; não há fallback silencioso de valores inválidos.
Esse contrato interno não é uma entrada pública e não autoriza consulta de
auditorias por conta própria. O histórico permanece nos dois eventos
`CONFIGURACAO` por salvamento, ligados pelo mesmo `request_id`, executor e pelas
versões/IDs das configurações. Ambos incluem valor anterior e novo. Falha em
qualquer gravação desfaz o par inteiro, inclusive a primeira auditoria.

O consumidor de retenção usa o histórico completo das decisões, e não somente
o último par retornado por `auditoria.read()`. Eventos e decisões são lidos na
mesma transação `RepeatableRead`; pares inconsistentes geram erro controlado.
O cálculo não grava novas auditorias nem altera conteúdo original. Datas,
fronteiras e consumo pela DAN-43 estão no
[contrato de cálculo na leitura](../../AUDITORIA.md#cálculo-na-leitura--dan-44).
Não há migration nova, exclusão ou alteração do conteúdo histórico.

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
