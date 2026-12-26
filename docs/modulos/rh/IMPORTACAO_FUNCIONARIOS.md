# Importação de funcionários

## Modelos para o RH

Em **RH/DP → Funcionários → Importar funcionários**, escolha ou arraste um CSV em UTF-8
ou um Excel (.xlsx) de uma aba. Cada arquivo pode ter até 10 MiB, sem limite fixo de linhas.
Para Excel, o limite de expansão dos arquivos XML lidos é de 64 MiB. Use valores simples
nas colunas importadas. Fórmulas nessas colunas geram erro na linha.

1. **Arquivo** — Selecione ou arraste a planilha e clique em **Ver prévia**. Ainda não há gravação.
2. **Revisão** — Quando houver erros, a tela abre com os motivos agrupados.
   A opção **Ignorar prazo de experiência em dias** aparece somente se a prévia apontar
   erro nessa coluna. Ela vem desmarcada. Ao marcá-la, o sistema
   desconsidera apenas a coluna **Prazo de experiência** em todas as linhas, inclusive na
   comparação de duplicatas. Novos vínculos ficam sem esse prazo e os existentes mantêm o
   valor cadastrado. As datas de fim e a prorrogação continuam sendo validadas e importadas.
   A coluna deve permanecer no cabeçalho. Alterar a opção na revisão recalcula a prévia
   antes da confirmação. A opção permanece visível enquanto marcada para permitir desfazer
   a escolha. Ela vale apenas para o arquivo atual. Expanda cada motivo para
   consultar orientações e localizar as linhas na planilha. Cada linha com erro mostra o campo
   e o valor que precisa de correção. Células vazias aparecem como **Em branco**. Fórmulas e erros
   do Excel recebem um aviso. O valor exibido não é incluído na mensagem salva no histórico.
   Use os filtros por situação ou busque
   por nome ou código. O percentual de linhas válidas inclui as que não precisam de alteração.
   Quando houver linhas com erro e alterações válidas, marque **Importar apenas as linhas válidas**
   para habilitar a confirmação. A revisão informa quantas linhas com erro ficarão de fora.
   Se preferir corrigir tudo primeiro, escolha **Outro arquivo** e envie a planilha corrigida.
   Cada nova prévia exige uma nova escolha se ainda houver erros.
   O botão **Importar** mostra quantas linhas serão gravadas no arquivo inteiro, independentemente
   da busca, do filtro ou da página. Erros e linhas sem alteração ficam de fora.
   Sem alterações válidas, não há botão de importação. Se os dados mudarem ou passarem 15 minutos,
   gere outra prévia. **Cancelar** descarta a prévia.
3. **Resultado** — Confira os totais por situação. Se houver erros, use **Revisar erros** para
   consultar o relatório sem gravar o lote novamente. **Voltar ao resultado** retorna ao resumo.
   **Concluir** fecha a janela. Corrija os dados de origem e envie o arquivo novamente se necessário.

- [Excel em branco](modelos/funcionarios.xlsx) com cabeçalhos obrigatórios em azul-escuro e opcionais em verde. As primeiras 1.000 linhas de dados têm formatação e listas de seleção.
- [CSV em branco](modelos/funcionarios.csv) em UTF-8 com separador de ponto e vírgula.
- [Exemplo fictício de readmissão](modelos/exemplo-readmissao.xlsx) com três vínculos da mesma pessoa, fora de ordem. Use apenas para consulta.

## Preenchimento

Envie a planilha original com as 27 colunas sem editar o cabeçalho. O sistema descarta
**e-mail, Idade, Centro de custo, Banco/Agência, Conta, Digito, Cargo atual e CBO cargo atual**.
Também é possível usar o modelo reduzido abaixo. O sistema identifica as colunas
pelo nome e rejeita cabeçalhos incompletos, desconhecidos ou duplicados. Use uma linha por vínculo.
O RH escolherá o centro de custo (contrato) após o cadastro em Licitações. Setor não consta no arquivo de origem.
Em ambos os modelos, o RH vincula o cargo depois da importação, selecionando um cargo cadastrado no sistema.
Admissões e readmissões ficam sem cargo. A atualização preserva cargo, contrato e setor do vínculo existente.

Preencha os oito campos obrigatórios em cada linha. No Excel, ao abrir o CSV, use
**Dados → De Texto/CSV** e defina CPF, CEP e Código como texto antes de carregar.
Isso preserva os zeros iniciais. Ao colar dados no modelo Excel, cole somente os valores.

| Colunas | Campos em ordem | Como preencher |
| --- | --- | --- |
| A–B | Código, Nome | Obrigatórios. Código único e permanente do vínculo e nome completo da pessoa. |
| C–H | Logradouro, Endereço, Bairro, Cidade, Telefone, Celular | Opcionais. Mantenha telefone e celular como texto. |
| I | CEP | Obrigatório. Oito dígitos, com ou sem hífen. |
| J–K | Sexo, Deficiência | Obrigatórios. Use Masculino ou Feminino e Sim ou Não, respectivamente. |
| L–M | Data de nascimento, Data de admissão | Obrigatórias. Use DD/MM/AAAA. |
| N | Data de desligamento | Opcional. Use DD/MM/AAAA. A saída pode coincidir com a admissão ou ser posterior. |
| O–R | Prazo de experiência, Fim do prazo de experiência, Prorrogação, Fim da prorrogação | Opcionais. Prazos inteiros de 0 a 365 dias. Datas em DD/MM/AAAA, preservadas sem recálculo. |
| S | CPF | Obrigatório. CPF válido com 11 dígitos, com ou sem pontuação. |
| T | Cargo atual | Mantenha a coluna no arquivo. O conteúdo é ignorado e pode ficar em branco. |

## Atualizações e histórico

O CPF sem pontuação identifica a pessoa. Para cada CPF, confira as admissões em ordem
cronológica junto com o histórico já salvo, independentemente da posição no arquivo.

| Situação | Resultado esperado |
| --- | --- |
| CPF novo | Cadastrar a pessoa uma vez e registrar seus vínculos. |
| Mesmo CPF, admissão e código | Atualizar apenas dados alterados. Ignorar repetições idênticas, inclusive em reimportações. |
| Desligamento informado para vínculo ativo | Registrar a saída e encerrar a movimentação atual. |
| Nova admissão após desligamento, com código novo | Criar outro vínculo e manter todos os anteriores. |
| Célula opcional vazia | Preservar o valor existente, inclusive contrato e desligamento. Em vínculo novo, deixar o campo sem valor. |
| Dados pessoais diferentes entre admissões | Priorizar a admissão mais recente, inclusive se já estiver salva. Uma linha histórica não deve sobrescrever dados atuais. |
| Mesmo CPF e admissão com dados contraditórios ou códigos diferentes | Sinalizar as linhas conflitantes para correção. |
| Código reutilizado, saída anterior à admissão ou períodos sobrepostos | Sinalizar para correção. Nunca inferir uma saída nem aceitar dois vínculos ativos. |
| Readmissão dependente de desligamento ausente ou inválido | Sinalizar também a readmissão e aguardar a correção. |

No exemplo, a admissão de 2025 aparece primeiro. O resultado esperado em qualquer
ordem é uma pessoa, dois vínculos encerrados (000001 e 000085) e um ativo (000342).
Repetir o arquivo deve manter esse resultado.

## Segurança e persistência

O servidor exige `rh.funcionarios.importar` nos modelos, na prévia e na confirmação.
O arquivo é lido em memória. O navegador o reenvia ao confirmar e o servidor confere
a assinatura da prévia, vinculada ao usuário, ao conteúdo relevante e à situação no banco.
As linhas rejeitadas não impedem linhas independentes. A confirmação usa um bloqueio exclusivo
por importação, compartilhado em modo de leitura pelos cadastros manuais que reservam CPF ou
código. Se outra operação já ocupar o bloqueio, aguarde e gere outra prévia. As inserções
são divididas em grupos de até 500 dentro de uma única transação. Em caso de erro inesperado,
informe ao suporte o código de rastreamento exibido na tela. O evento `rh.importacao.falha`
registra a etapa e códigos técnicos, sem incluir dados da planilha.
Falha técnica reverte o lote inteiro,
inclusive os itens do relatório e a auditoria. Uma nova movimentação recebe origem
`IMPORTACAO` e início no instante da importação. Para vínculos históricos já encerrados,
a movimentação também é encerrada nesse instante. As datas trabalhistas ficam no vínculo.
