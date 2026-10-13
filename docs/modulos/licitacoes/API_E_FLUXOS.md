# API e fluxos — Licitações

## Clientes

A consulta paginada de Clientes exige
`licitacoes.clientes.visualizar` e permite busca por nome e filtro por registros
ativos, inativos ou todos.

Criação, edição, inativação e reativação exigem, respectivamente:

```text
licitacoes.clientes.criar
licitacoes.clientes.editar
licitacoes.clientes.inativar
licitacoes.clientes.reativar
```

Criação e edição ocorrem em modal. As escritas validam nome e CNPJ, preservam a
unicidade normalizada do nome e a unicidade do documento, usam `versao` para
concorrência e registram auditoria na mesma transação. CNPJ é obrigatório na
criação; na edição, campo omitido preserva o valor e string vazia remove.
O DTO da listagem inclui `cnpj: string | null` para preencher a edição,
sem alterar busca, filtros ou colunas da listagem.

`GET /api/licitacoes/clientes/cnpj?cnpj=...` exige sessão válida e permissão
`licitacoes.clientes.criar` **ou** `licitacoes.clientes.editar` antes da consulta.
O service valida o documento e consulta exclusivamente
`https://open.cnpja.com/office/{cnpj}`, sem seguir redirects, com timeout
de 8 segundos e validação do CNPJ retornado, razão social e situação cadastral.
Devolve apenas `cnpj`, `razaoSocial` e `situacaoCadastral`, sem cache compartilhado.
Respostas inválidas e falhas usam mensagens próprias: documento inválido (400),
não encontrado (404), consulta indisponível (503), além de 401/403 na autorização.
Nenhum payload completo do provedor é exposto ou persistido.

A API pública do CNPJá dispensa chave e permite 5 consultas por minuto por IP
(documentação: https://cnpja.com/api/open). HTTP 429 é tratado como
indisponibilidade, sem impedir salvar dados localmente válidos. O adapter valida
`taxId`, `company.name` e `status.text` e devolve apenas o contrato interno
`cnpj`, `razaoSocial` e `situacaoCadastral`. Dados consultados podem ter defasagem.

Quando já existir um Cliente inativo com o mesmo nome normalizado, uma nova
criação deve ser rejeitada e o cadastro existente deve ser reativado.

## Consulta de Contratos

A consulta privada `GET /api/licitacoes/contratos` exige
`licitacoes.contratos.visualizar` e aceita:

```text
busca
status
situacao
estadoId
clienteId
gestorId
diretorId
statusVigencia
semaforo
pagina
```

A busca textual considera código, nome fantasia e identificação formal do
Contrato. A resposta inclui os registros paginados, os filtros normalizados e as
referências utilizadas nos filtros relacionais.

### Exportação CSV de Contratos

```text
GET /api/licitacoes/contratos/exportacao
```

A exportação exige conjuntamente:

```text
licitacoes.contratos.visualizar
licitacoes.contratos.visualizar_valores
```

Aceita os mesmos filtros da consulta de Contratos, exceto que ignora a página,
e exporta todos os resultados correspondentes, inclusive registros ativos e
inativos quando o filtro de status estiver em `TODOS`. O arquivo é CSV com BOM
UTF-8, separador `;`, datas em `dd/MM/aaaa` e valores numéricos no formato
pt-BR, para abertura no Excel.

O limite é de 10.000 linhas. Acima dele, a rota retorna erro orientando o
usuário a refinar os filtros. A rota não registra auditoria por ser uma
operação de leitura.

`nomeFantasia` é retornado como rótulo operacional principal, enquanto
`contrato` permanece disponível como objeto. Sem nome fantasia, usar código ou
“Contrato sem identificação — <ID>”.

O repositório somente seleciona `valorContratual` quando a consulta também está
autorizada por `licitacoes.contratos.visualizar_valores`. Sem essa permissão, a
resposta devolve `valorContratual: null`; a interface aplica apenas a máscara de
apresentação sobre esse DTO já sanitizado.

A resposta inclui `diasRestantesVigencia`, `statusVigencia` e `semaforo`
calculados no backend pelo classificador único do domínio. A interface apenas
apresenta esses resultados e nunca refaz o cálculo. Os filtros por status de
vigência e semáforo também são aplicados no backend antes da paginação.

## Detalhe de Contrato

```text
GET /api/licitacoes/contratos/{id}
```

Exige `licitacoes.contratos.visualizar`. A projeção inclui identificação,
responsáveis, prazos, garantias, demais campos persistidos e a mesma
classificação derivada de vigência utilizada pela listagem.

Os quatro campos financeiros protegidos (`valorContratual`, `saldoEstimado`,
`percExecutado` e `garantias[].valorGarantia`) somente são selecionados pelo repository e
serializados no DTO quando o usuário possui
`licitacoes.contratos.visualizar_valores`. Sem essa permissão, todos são
devolvidos como `null` antes de qualquer dado chegar ao cliente.

As capacidades `editar`, `inativar` e `reativar` são derivadas no backend a
partir das permissões efetivas e do estado atual do registro.

## Criação de Contrato

A criação exige conjuntamente:

```text
licitacoes.contratos.criar
licitacoes.contratos.editar_valor
```

O cadastro não depende de configuração de vigência.

A interface consulta o contexto por:

```text
GET /api/licitacoes/contratos/criacao
```

Essa consulta exige a mesma combinação de permissões da criação e retorna
somente Estados, Clientes ativos, Gestores com vínculo ativo e cargo atual na
categoria `GERENCIA`, Diretores com vínculo ativo e cargo atual na categoria
`DIRETORIA`.

A escrita utiliza a Server Action `createContratoAction`:

```text
autorizar criar + editar_valor
→ validar payload e ordem das datas
→ adquirir lock pelo código quando preenchido
→ validar Cliente e responsáveis quando preenchidos
→ criar Contrato
→ registrar auditoria na mesma transação
→ retornar o identificador para navegar ao detalhe
```

O backend valida novamente todas as condições independentemente dos controles
apresentados pelo formulário.

Campos de preenchimento ausentes/vazios são persistidos como `null`; situação
usa `ATIVO` por padrão. Datas e relações são opcionais nos DTOs. `dtInicioVigCont`
separa o início da vigência da execução (`dtInicioCont`). `renovavel` não integra
payloads ou novas auditorias. Detalhe/edição retornam `prazoExecDias` e
`prazoVigCont`, calculados no backend somente com o respectivo par de datas.
Sem início ou fim da vigência, `vigencia` é `null`; esses contratos continuam
na listagem/CSV sem filtros derivados. CSV inclui Objeto e as duas datas de
início, sem Renovável, e representa campos ausentes como “Não informado”.

## Atualização

- código opcional pode ser preenchido, alterado ou apagado na edição comum;
- versão obrigatória;
- responsável não elegível deve ser substituído ou removido. Gestor exige vínculo ativo e
  cargo atual `GERENCIA`; Diretor exige vínculo ativo e cargo atual
  `DIRETORIA`. A referência histórica continua disponível somente para manter
  a identificação do responsável já associado ao Contrato.

Alterar qualquer campo financeiro protegido exige conjuntamente:

```text
licitacoes.contratos.editar
licitacoes.contratos.editar_valor
```

Campos financeiros protegidos:

```text
valorContratual
saldoEstimado
percExecutado
garantias[].valorGarantia
```

Valores reais desses campos somente podem ser retornados com
`licitacoes.contratos.visualizar_valores`. A redaction deve ocorrer no backend.

A edição usa a página privada `/licitacoes/contratos/[id]/editar` e a consulta
`GET /api/licitacoes/contratos/[id]/edicao`, ambas protegidas por
`licitacoes.contratos.editar`. A escrita usa `updateContratoAction`, valida o
payload no backend, rejeita Contrato inativo, aplica concorrência otimista pela
`versao` recebida e grava os valores anterior e posterior na mesma transação de
auditoria. Campos financeiros ausentes são preservados; quando presentes, a
Server Action exige também `licitacoes.contratos.editar_valor`.

## Reativação

```json
{
  "versao": 3,
  "codigo_novo": "ctr-017-b",
  "justificativa": "opcional"
}
```

A permissão de reativação também autoriza alterar o código nesse fluxo.

As transições de registro usam Server Actions separadas e exigem,
respectivamente, `licitacoes.contratos.inativar` e
`licitacoes.contratos.reativar`. Ambas recebem `id` e `versao`, confirmam o
estado atual no backend, usam lock transacional, rejeitam a transição repetida
e gravam a auditoria de antes/depois na mesma transação. Na reativação, o código
opcional é validado novamente contra os Contratos ativos, com lock pelo código
efetivo. Código omitido na reativação preserva o atual; vazio limpa. Criação,
edição e reativação aceitam múltiplos contratos sem código.

## Vigência fixa

O endpoint de configuração e suas Server Actions foram removidos. As respostas
de contratos não incluem `vigenciaConfiguration`, `canViewVigencia`,
`canConfigureVigencia` nem `nvAlerta`. O CSV também não inclui nível de alerta.
Listagem, detalhes e exportação usam o mesmo classificador fixo; filtros derivados
continuam aplicados antes da paginação. Não há opção de semáforo laranja.

## Auditoria e valores financeiros

`auditoria.visualizar_licitacoes` não concede acesso financeiro.

Valores financeiros em eventos de auditoria somente podem ser retornados quando
o usuário também possuir `licitacoes.contratos.visualizar_valores`. A redaction
deve ocorrer no backend.

### Consulta da Auditoria de Licitações

```text
GET /api/licitacoes/auditoria
```

A rota exige `auditoria.visualizar_licitacoes`, fixa o módulo consultado como
`LICITACOES` no repository e aceita somente filtros representados pelo modelo
persistido:

```text
inicio
fim
usuarioId
entidade
acao
contratoId
pagina
```

O filtro de Contrato corresponde a eventos com `entidade = CONTRATO` e o mesmo
`entidadeId`. A resposta inclui os snapshots anterior e posterior, campos
alterados, versão, request ID, autor e referências dos filtros.

Sem `licitacoes.contratos.visualizar_valores`, os quatro campos financeiros
protegidos são substituídos recursivamente por um marcador constante em
snapshots, payloads e estruturas de diff. A sanitização ocorre no service antes
da serialização da resposta; nomes de campos e dados não financeiros são
preservados para investigação.

## Cálculos retornados

```text
prazo_exec_dias
prazo_vig_cont
dias_restantes_vigencia
status_vigencia
semaforo
gestor_inativo
diretor_inativo
```

`prazo_exec_dias` conta dias corridos de forma inclusiva: as datas de início e
encerramento fazem parte do prazo.

A classificação de vigência utiliza o dia civil de `America/Sao_Paulo` e
calcula `dias_restantes_vigencia` pela diferença entre a data final da vigência
e a data atual. O dia do encerramento retorna `0`; dias posteriores retornam
valores negativos.

O contrato derivado da classificação segue:

```text
data atual anterior ao início → NAO_INICIADO, semaforo null
data atual posterior ao fim   → VENCIDO, semaforo null
0 a 60 dias restantes        → A_VENCER, VERMELHO
61 a 90 dias restantes       → A_VENCER, AMARELO
acima de 90 dias restantes   → REGULAR, VERDE
```

Os limites de cada faixa são inclusivos. A classificação não é persistida no
Contrato e deve ser produzida no backend por uma única regra de domínio.

## Coleção de garantias

Criação recebe `garantias: [{ tpGarantia, valorGarantia, vigGarantia }]`.
Edição recebe `garantias: [{ id?, tpGarantia, valorGarantia?, vigGarantia }]`.
Os IDs dos itens existentes devem pertencer ao contrato e não podem repetir.
Omitir a coleção preserva todos os itens; enviar `[]` remove todos. Valores
omitidos são preservados. Garantias salvas omitidas são removidas somente com
`editar_valor`; essa autorização é conferida dentro da transação, sob lock.
IDs novos são gerados pelo backend e posições acompanham a ordem dos itens.

As Server Actions recebem a coleção como JSON no campo `garantias` do FormData
e validam novamente seu conteúdo. Respostas de detalhe/edição incluem
`garantias` ordenadas, com ID, posição e os três campos; datas são ISO e valores
strings decimais ou null. Campos singulares antigos não são aceitos.
A auditoria registra a coleção antes/depois e faz redaction recursiva dos valores.

CSV mantém uma linha por contrato e as três colunas de garantia. Com um item,
preserva o formato anterior; com vários, cada célula contém itens numerados
separados por quebras de linha, incluindo “Não informado” para ausências.
A numeração é correspondente nas três colunas e o escaping de aspas, separador
e quebras de linha é aplicado à célula inteira.
