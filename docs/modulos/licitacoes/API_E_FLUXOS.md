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
`contrato` permanece disponível como identificação formal.

O repositório somente seleciona `valorContratual` quando a consulta também está
autorizada por `licitacoes.contratos.visualizar_valores`. Sem essa permissão, a
resposta devolve `valorContratual: null`; a interface aplica apenas a máscara de
apresentação sobre esse DTO já sanitizado.

A resposta inclui `diasRestantesVigencia`, `statusVigencia` e `semaforo`
calculados no backend pelo classificador único do domínio. A interface apenas
apresenta esses resultados e nunca refaz o cálculo. Os filtros por status de
vigência e semáforo também são aplicados no backend antes da paginação.

A consulta retorna ainda o estado da configuração global (`VAZIA`, `INVALIDA`
ou `VALIDA`) e seus problemas descritivos. Sem configuração válida, a
classificação é devolvida como `null`, os filtros derivados são normalizados
para `TODOS` e a interface informa explicitamente por que esses recursos estão
indisponíveis. Os filtros operacionais e a listagem dos Contratos continuam
funcionando normalmente.

## Detalhe de Contrato

```text
GET /api/licitacoes/contratos/{id}
```

Exige `licitacoes.contratos.visualizar`. A projeção inclui identificação,
responsáveis, prazos, garantia, demais campos persistidos e a mesma
classificação derivada de vigência utilizada pela listagem.

Os quatro campos financeiros protegidos (`valorContratual`, `saldoEstimado`,
`percExecutado` e `valorGarantia`) somente são selecionados pelo repository e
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

Antes de persistir o primeiro Contrato, o backend deve confirmar a existência de
uma configuração global de vigência válida. A criação deve ser rejeitada quando
essa configuração não existir.

Na interface, a ausência da configuração deve:

- direcionar usuários com `licitacoes.configuracoes_vigencia.editar` para o
  fluxo de configuração;
- apresentar bloqueio informativo aos demais usuários.

A interface consulta o contexto por:

```text
GET /api/licitacoes/contratos/criacao
```

Essa consulta exige a mesma combinação de permissões da criação e retorna
somente Estados, Clientes ativos, Gestores com vínculo ativo e cargo atual na
categoria `GERENCIA`, Diretores com vínculo ativo e cargo atual na categoria
`DIRETORIA`, o estado da configuração global e a capacidade de editar as
faixas.

A escrita utiliza a Server Action `createContratoAction`:

```text
autorizar criar + editar_valor
→ validar payload e ordem das datas
→ exigir configuração global válida
→ adquirir lock pelo código normalizado
→ validar Cliente e responsáveis ativos
→ criar Contrato
→ registrar auditoria na mesma transação
→ retornar o identificador para navegar ao detalhe
```

O backend valida novamente todas as condições independentemente dos controles
apresentados pelo formulário.

## Atualização

- código não é aceito na edição comum;
- versão obrigatória;
- responsável não elegível deve ser substituído. Gestor exige vínculo ativo e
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
valorGarantia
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
opcional é validado novamente contra os Contratos ativos.

## Configuração global de vigência

Não existe seed obrigatório de faixas iniciais.

A consulta privada `GET /api/licitacoes/configuracoes-vigencia` exige
`licitacoes.configuracoes_vigencia.visualizar`. A resposta contém somente os
campos operacionais das faixas:

```text
id
ordem
diasMin
diasMax
statusVigencia
semaforo
ativo
versao
```

Faixas ativas são retornadas antes das inativas. Dentro de cada grupo, a ordem
persistida é respeitada, com o identificador usado apenas como desempate
determinístico. A versão é retornada para sustentar o controle de concorrência
das mutações; timestamps não são expostos.

A resposta também informa `canEdit` e o estado calculado da configuração:

```text
VAZIA     nenhuma faixa ativa
INVALIDA  intervalo inválido, ordem repetida, lacuna, sobreposição ou cobertura incompleta
VALIDA    cobertura contínua de 0 até uma última faixa sem limite máximo
```

Quando inválida, a resposta inclui os problemas operacionais do conjunto. O
service expõe a mesma validação por `requireValidConfiguration()`, que deve ser
usada pelo fluxo de criação de Contratos antes da persistência.

As mensagens devem identificar a causa e orientar a correção. Exemplos:

```text
A primeira faixa precisa começar em 0 dias.
Faltou cobrir o intervalo de 16 a 19 dias.
As faixas de 10–20 e 15–30 dias estão sobrepostas.
A última faixa precisa ficar sem limite máximo.
```

Quando nenhuma faixa ativa existir, a interface indica que a configuração é
necessária e que a criação de Contratos permanece indisponível.

`licitacoes.configuracoes_vigencia.editar` autoriza:

```text
criar faixa
editar faixa
inativar faixa
reordenar faixa
```

As operações permanecem sujeitas às validações de intervalo, ordem,
concorrência e auditoria transacional. Todas usam a mesma permissão de edição,
independentemente dos controles apresentados no frontend.

As mutações são executadas por Server Actions e seguem o fluxo:

```text
autorizar licitacoes.configuracoes_vigencia.editar
→ validar payload Zod
→ adquirir lock transacional global da configuração
→ validar o conjunto ativo
→ persistir com controle otimista por versao
→ registrar auditoria na mesma transação
→ invalidar a consulta do drawer
```

A criação adiciona a faixa ao final da ordem ativa. A edição altera limites,
status e semáforo. A inativação preserva a faixa como histórico. A reordenação
recebe o conjunto ativo completo com suas versões, rejeitando listas ausentes,
duplicadas ou desatualizadas. Não existe reativação nesse fluxo.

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
durante a vigência            → status e semáforo da faixa ativa aplicável
```

Os limites de cada faixa são inclusivos. A classificação não é persistida no
Contrato e deve ser produzida no backend por uma única regra de domínio.
