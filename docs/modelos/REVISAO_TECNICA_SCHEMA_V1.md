# Revisão técnica do schema V1

> Documento histórico da revisão anterior à implementação. A fonte executável
> atual é `prisma/schema.prisma` e `prisma/migrations/`. As decisões bloqueadoras
> descritas abaixo já foram encerradas.
>
> A migration `0004_remodelagem_funcionarios` substituiu a lotação direta e o
> status de `Funcionario` por vínculos empregatícios e movimentações históricas.
> As seções abaixo que descrevem o desenho anterior permanecem apenas como
> registro histórico.

## Resultado

Na etapa registrada por este documento, o modelo conceitual estava coerente, mas
o draft Prisma ainda não podia ser transformado diretamente em migration.

Foram identificados bloqueadores de configuração, lacunas de modelagem e
constraints que precisam ser incorporadas.

## 1. Configuração do Prisma

O draft atual contém:

```prisma
datasource db {
  provider  = "postgresql"
  url       = env("DATABASE_URL")
  directUrl = env("DIRECT_URL")
}
```

Essa estrutura corresponde ao padrão anterior do Prisma.

Para uma adoção baseada no Prisma ORM 7, as URLs devem sair do `schema.prisma`
e ir para `prisma.config.ts`.

A versão principal do Prisma ainda precisava ser confirmada nessa etapa. A decisão
final adotou Prisma ORM 7.

## 2. Vínculo entre cadastro e funcionário

O usuário local nasce somente depois da confirmação do e-mail.

Entretanto, o bootstrap precisa saber qual funcionário foi validado no início do
cadastro.

Naquele momento, a documentação ainda não definia onde essa associação confiável
ficaria armazenada entre:

```text
validação do CPF
→ criação no Supabase Auth
→ confirmação do e-mail
→ primeiro login
```

A decisão atual combina a pendência operacional local com o vínculo confiável em
`app_metadata.funcionario_id`, conforme:

```text
docs/autenticacao/VINCULO_CADASTRO_FUNCIONARIO.md
```

## 3. Models documentados, mas ausentes do draft

A arquitetura aprovada inclui:

- lotes de importação de funcionários;
- resultados por linha;
- destinatários de alertas;
- pendência de funcionário inativo com usuário ativo.

Esses models não estão no `schema-prisma-v1.prisma` atual.

Eles podem entrar na migration inicial ou em migrations funcionais posteriores.

## 4. Dependência circular de RH e Licitações

```text
funcionarios.contrato_id → contratos.id
contratos.gestor_id → funcionarios.id
contratos.diretor_id → funcionarios.id
```

Isso é válido no banco, mas interfere na ordem das migrations.

Uma estratégia incremental deve criar RH antes de Contratos e adicionar
`funcionarios.contrato_id` quando a tabela de contratos existir.

## 5. Constraints já confirmadas

Devem ser garantidas pelo banco:

### Contratos

- código lowercase;
- código sem espaço;
- código não vazio;
- código único entre ativos;
- datas em ordem;
- nível de alerta entre 1 e 5;
- versão maior ou igual a 1.

### Usuários

- usuário regular ligado a funcionário;
- Admin sem vínculo obrigatório com funcionário;
- apenas um Admin ativo;
- versão maior ou igual a 1.

### Funcionários

- CPF com exatamente 11 dígitos;
- CPF único entre ativos e inativos;
- versão maior ou igual a 1.

### Redefinição de senha

- tentativas entre 0 e 3;
- expiração posterior à criação;
- no máximo uma redefinição ativa por usuário;
- nova redefinição deve invalidar a anterior.

### Faixas de vigência

- mínimo não negativo;
- máximo nulo ou maior/igual ao mínimo;
- faixas apenas para `REGULAR` e `A_VENCER`;
- ordem única entre faixas ativas;
- intervalos ativos sem sobreposição.

## 6. Integridade referencial

O draft não declara ações `onDelete` em várias relações.

Como a aplicação usa exclusão lógica, a proposta é:

- `Restrict` nas relações históricas e operacionais;
- `SetNull` apenas onde a relação é opcional e a perda do vínculo é aceitável;
- evitar `Cascade` em entidades que precisam de histórico.

A configuração exata deve ser revisada antes da migration.

## 7. CPF

O draft usa `Char(11)`.

A proposta técnica é:

```prisma
cpf String @unique @db.VarChar(11)
```

e uma constraint SQL que aceite apenas:

```text
^[0-9]{11}$
```

Isso evita preenchimento silencioso típico de tipo fixo.

## 8. Índices parciais

Os índices principais são:

```text
contratos.codigo único onde ativo = true
usuarios somente um ADMIN onde status = ATIVO
redefinicoes_senha somente uma ATIVA por usuário
faixas_vigencia ordem única onde ativo = true
```

Até a decisão de utilizar ou não preview features, esses índices devem permanecer
em SQL customizado da migration.

## 9. Auditoria

`auditorias.entidade_id` usa UUID.

Isso atende as entidades atuais com ID UUID.

Para relações compostas, como `usuarios_perfis`, a auditoria deve registrar o ID
da entidade principal e os dados alterados no JSON, sem exigir ID próprio na
tabela de ligação.

## 10. Conclusão

As três decisões bloqueadoras foram encerradas e incorporadas ao schema executável
e às migrations versionadas na raiz.
