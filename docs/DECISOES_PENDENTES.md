# Decisões pendentes

## Não bloqueiam o schema 0001 e 0002

- validação do SMTP atualmente configurado e do cron-job.org na Vercel (DAN-57),
  incluindo limites da conta e agendamento; o usuário autorizou a futura
  validação manual na produção existente com dados sintéticos. A escolha técnica
  revisada pelo usuário em 29/10/2026
  está aprovada na [ADR-023](adrs/ADR-023-entrega-email-smtp.md);
- atribuição da implementação do evento de RH que dispara o alerta;
- fluxo interno para criação e administração futura de contas;
- retenção futura ou anonimização dos registros do rate limit.

A política inicial de notificações foi aprovada em 28/09/2026 na DAN-55:
recuperação do Admin e vínculo encerrado com usuário ativo. Canais,
destinatários, obrigatoriedade e tratamento de falha estão registrados em
[Administração](modulos/admin/README.md#notificações--decisão-aprovada-em-28092026),
implementada como política e contrato interno na DAN-55; os produtores de
negócio e a entrega de e-mail continuam nas issues responsáveis.

## Conferir antes de novas migrations no public

O fluxo aprovado em 09/10/2026 valida primeiro no Docker (dev/test) e aplica as
migrations revisadas em public após aprovação humana da issue. Consulte
[Ambientes](AMBIENTES.md). As condições abaixo continuam sendo verificadas para
cada aplicação; a aprovação do fluxo não comprova backup ou comunicação.

- shadow database separado quando o workflow de geração exigir (não utilizado por `migrate deploy`);
- confirmação do schema de destino;
- revisão do SQL em banco descartável;
- política de comunicação entre desenvolvedores;
- backup do ambiente compartilhado.

## Autenticação e alteração de e-mail

A política da troca administrativa de e-mail de contas regulares foi aprovada
em 28/09/2026 na DAN-35. Confirmação pelo responsável, troca direta sem links,
sincronização, compensação e bloqueio por inconsistência estão definidos em
[Administração](modulos/admin/README.md#alteração-administrativa-de-e-mail--decisão-aprovada-em-28092026).
A implementação da ADM-007 foi concluída em 06/10/2026, com testes de
persistência no schema `test` e Auth simulado. A migration foi aplicada em
`public` com autorização explícita em 06/10/2026 e a estrutura foi conferida,
preservando os dados existentes. A validação com conta controlada no Supabase
real permanece pendente. A reconciliação posterior continua na DAN-47.

Continuam fora desse contrato e pendentes de decisão/validação específica:

- alteração de e-mail da conta Admin;
- garantia de revogação global de tokens no provedor. A DAN-35 garante
  encerramento dos acessos na aplicação por controle do backend.

## Cadastro público

As regras de pendência, rate limit, HMAC, reenvio, compensações e vínculo por
`app_metadata.funcionario_id` estão fechadas.

Continuam pendentes:

- validar a integração com um projeto real do Supabase Auth;
- configurar e validar manualmente a Site URL, as Redirect URLs e o SMTP;
- configurar e validar manualmente o template **Confirm signup** com:

```text
{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email
```

O primeiro Admin foi criado em 31/07/2026 e o mecanismo CLI foi encerrado. Login,
logout, proteção inicial de rotas privadas, layout autenticado e dashboard inicial
estão implementados. Métricas, atalhos e navegação dos módulos aguardam a
implementação de cada área. O teste real do autocadastro continua dependendo do
módulo RH/DP possuir pessoas com CPF e vínculo empregatício ativo.
