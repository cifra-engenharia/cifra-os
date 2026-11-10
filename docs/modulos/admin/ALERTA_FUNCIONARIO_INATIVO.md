# Alerta de vínculo empregatício encerrado com usuário ativo

## Regra

RH controla funcionário e vínculo empregatício.

Admin controla usuário.

O encerramento do vínculo ativo não inativa automaticamente a conta.

## Fluxo

```text
RH encerra vínculo empregatício
→ auditoria
→ verificar usuário vinculado
→ se usuário estiver ativo, gerar alerta
→ enviar e-mail aos destinatários configurados
→ exibir pendência no módulo Administrador
→ Admin avalia
→ Admin inativa usuário
→ usuário perde acesso
```

## Destinatários

- um ou mais e-mails;
- configurados no módulo Administrador;
- somente Admin pode alterar.

## Situações

### Pessoa sem usuário

Não existe conta para inativar.

### Pessoa com usuário já inativo

Não existe pendência de acesso.

### Pessoa com usuário ativo

Gerar alerta e manter acesso até a ação do Admin.

## Estado da implementação

A política do evento e a infraestrutura de persistência, SMTP, retry e reenvio
estão em [Notificações](NOTIFICACOES.md). A resolução operacional está na
[Central de pendências](CENTRAL_PENDENCIAS.md). Permanece pendente integrar o
produtor do desligamento do RH a esse contrato. O fluxo acima expressa a regra
aprovada, não uma validação ponta a ponta desse produtor.
