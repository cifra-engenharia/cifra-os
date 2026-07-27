# Importação de funcionários

## CSV

Colunas:

```text
nome
cpf
```

## Regras

- normalizar CPF;
- validar CPF;
- consultar ativos e inativos;
- ativo existente não duplica;
- inativo existente é sinalizado;
- não reativar automaticamente;
- linhas válidas podem ser importadas mesmo se outras forem inválidas;
- falha técnica na confirmação reverte o lote;
- preview;
- confirmação;
- relatório;
- importação por Operador RH, Gestor RH e Admin;
- exportação por Operador RH, Gestor RH e Admin.

A política de CPF duplicado dentro do mesmo arquivo continua pendente.
