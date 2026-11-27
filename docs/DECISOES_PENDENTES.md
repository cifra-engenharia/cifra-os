# Decisões pendentes

Revisado em 10/11/2026. Este documento distingue regras abertas de trabalho
operacional. O Linear é a fonte de execução; estes itens não autorizam mudança
de contrato, acesso a produção ou implementação fora de uma tarefa aprovada.

## Decisões ainda abertas

- Retenção ou anonimização dos registros de tentativas do rate limit.
- Alteração de e-mail da conta Admin, fora do contrato de contas regulares.
- Eventual garantia de revogação global de tokens no provedor. O contrato atual
  garante encerramento do acesso pelo backend da aplicação.
- Layout final do CSV de funcionários, resolução de Cargo/Contrato por nome e
  política de CPF duplicado no mesmo arquivo; ver [Importação](modulos/rh/IMPORTACAO_FUNCIONARIOS.md).
- Fonte consultável dos logs administrativos da DAN-60, ainda sem serviço
  selecionado no [contrato administrativo](modulos/admin/README.md).

## Trabalho operacional pendente

- Concluir a entrega DAN-62 após testes locais aprovados e commits autorizados;
  acompanhar eventual recorrência das falhas históricas e riscos residuais, conforme
  [relatório](relatorios/DAN-62-regressao-admin.md). O produtor RH e a DAN-48
  arquivada estão fora dessa rodada por decisão do usuário; exclusão não
  transforma essas capacidades em implementadas.

- Atribuir e implementar a integração do produtor de desligamento do RH com o
  [alerta de vínculo encerrado](modulos/admin/ALERTA_FUNCIONARIO_INATIVO.md).
  Política, persistência de pendências, SMTP, retry e reenvio já existem.
- Consolidar a validação completa do autocadastro com Auth local, pessoa
  sintética com CPF e vínculo ativo, confirmação de e-mail e bootstrap. RH já
  possui o cadastro necessário; falta comprovar o fluxo, não criar o módulo.
- Conferir Site URL, Redirect URLs e template **Confirm signup** no ambiente
  autorizado, conforme [Cadastro e login](autenticacao/CADASTRO_E_LOGIN.md).
  O template previsto permanece:

```text
{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email
```

- Consolidar evidência da alteração administrativa de e-mail e novo login com
  conta controlada no Auth local; o registro original da DAN-35 usou Auth
  simulado. A reconciliação posterior já está implementada pela DAN-47, conforme
  [Reconciliação de Auth e banco](modulos/admin/RECONCILIACAO_AUTH_BANCO.md).

Esses itens refletem lacunas dos registros consultados, não uma consulta atual
às issues ou aos ambientes. Encerramentos precisam de evidência operacional.

## Assuntos resolvidos

- Criação e administração interna de contas: implementadas no módulo Admin.
- SMTP e cron da DAN-57: decisão e ensaio operacional registrados na
  [ADR-023](adrs/ADR-023-entrega-email-smtp.md), incluindo ativação em 30/10/2026.
  Isso não valida o SMTP independente do Supabase Auth.
- Gestão da senha SMTP: implementada pela DAN-53; ativação por ambiente segue
  o contrato de [Secrets](modulos/admin/SECRETS.md).
- Vigência dos contratos: regra fixa vigente; configuração global substituída.
- Primeiro Admin: bootstrap concluído e mecanismo de produção encerrado.

## Procedimentos recorrentes

Para migrations, usar [Ambientes](AMBIENTES.md) e o
[checklist de aplicação](modelos/CHECKLIST_APLICACAO_MIGRATIONS.md).
Destino, backup, comunicação e shadow database quando exigido são conferidos
por operação. Aprovar testes locais não autoriza produção; a autorização
específica é solicitada somente depois dessa aprovação.
