# Modelo de dados — Licitações

## Cliente

`cnpj` é `VARCHAR(14)`, nullable e único, armazenado sem máscara e em maiúsculas.
A migration aditiva `0017_cliente_cnpj` mantém clientes existentes com `null`;
múltiplos registros sem documento são permitidos. A unicidade inclui inativos.
Razão social e situação retornadas pela consulta externa não são persistidas.
CNPJ integra os snapshots de auditoria e suas alterações incrementam `versao`
na mesma transação da escrita. A unicidade normalizada do nome permanece.

A aplicação da `0017` em `public`, em 09/10/2026, foi registrada no status do
projeto. Novas aplicações seguem [Ambientes](../../AMBIENTES.md); o registro
histórico não autoriza execução.

## Contrato

Principais colunas:

```text
id UUID
codigo
estado_id
contrato
nome_fantasia
gestor_id
diretor_id
cliente_id
dt_inicio_cont
dt_inicio_vig_cont
dt_enc_exec
dt_enc_vig_cont
situacao
reajuste_disp
adt_recomendado
valor_contratual
saldo_estimado
perc_executado
obs
ativo
versao
created_at
updated_at
```

A migration `0018_contratos_incompletos` torna anuláveis código, nome fantasia,
objeto (`contrato`), relações de Estado/Cliente/Gestor/Diretor, datas e valor
contratual. Adiciona `dt_inicio_vig_cont` opcional e copia `dt_inicio_cont` nos
registros existentes. Remove somente `renovavel`, sem modificar auditorias
históricas. Situação conserva `ATIVO` por padrão; controles técnicos não mudam.

Checks de formato, valores e cronologia existentes aceitam `null`. Um novo check
valida início ≤ fim da vigência; não compara os dois inícios. O índice único
parcial de código entre ativos admite múltiplos nulos. As FKs continuam restritivas.

A alteração exige código e schema compatíveis no deploy. Validar em dev/test;
aplicar em public somente após aprovação e checklist de migrations.

## Vigência calculada

A migration `0019_vigencia_fixa` remove `contratos.nv_alerta`, sua constraint,
`faixas_vigencia` e seus enums exclusivos. A classificação passa a utilizar
as regras fixas de 60/90 dias descritas em [Regras de negócio](REGRAS_DE_NEGOCIO.md).
Nenhuma classificação é persistida. Auditorias históricas são preservadas.
As duas permissões exclusivas da configuração e seus vínculos são removidos.

## Garantias do Contrato

`ContratoGarantia` (`contratos_garantias`) armazena exclusivamente as garantias:
ID UUID, `contrato_id` obrigatório, `posicao` inteira não negativa,
`tp_garantia` VARCHAR(100) opcional, `valor_garantia` DECIMAL(18,2) opcional
e não negativo, `vig_garantia` DATE opcional. A posição é única por contrato;
o vínculo usa FK restritiva. RLS está habilitada sem policies amplas.

A migration transacional `0020_contratos_garantias` bloqueia `contratos`,
interrompe se houver qualquer registro, cria a tabela e remove as três colunas
singulares. Não copia dados nem utiliza CASCADE na remoção de colunas.
Confirmar zero contratos antes de aplicar; divergências exigem revisão, sem
excluir registros. Código e migration precisam de deploy coordenado. Validada
em dev/test locais. A situação atual de public deve ser conferida no registro
operacional da issue; não foi consultada nesta curadoria.
