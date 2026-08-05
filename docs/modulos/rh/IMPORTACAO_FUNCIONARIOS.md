# Importação de funcionários

## Estado atual

A importação CSV ainda não foi implementada. O layout antigo limitado a `nome` e
`cpf` não representa a modelagem aprovada e não deve ser usado como contrato de
entrada.

## Regras

- normalizar CPF;
- validar CPF;
- localizar a pessoa pelo CPF único;
- permitir vínculos históricos distintos para o mesmo CPF;
- nunca reutilizar o código de um vínculo;
- considerar ativo somente o vínculo com `data_desligamento` nulo;
- persistir as datas finais de experiência e prorrogação como importadas, sem
  recálculo;
- criar a primeira movimentação com `inicio_em` igual ao instante da importação;
- não criar um segundo vínculo ou uma segunda movimentação atuais;
- linhas válidas podem ser importadas mesmo se outras forem inválidas;
- falha técnica na confirmação reverte o lote;
- preview;
- confirmação;
- relatório;
- importação por Operador RH, Gestor RH e Admin;
- exportação por Operador RH, Gestor RH e Admin.

A política de CPF duplicado dentro do mesmo arquivo continua pendente.

A resolução de Cargo ou Contrato por nome e o layout final do CSV também
continuam pendentes. Esta remodelagem não implementa nenhum desses fluxos.
