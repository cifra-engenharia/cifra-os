# Decisões pendentes

## Não bloqueiam o schema 0001 e 0002

- provedor e fluxo dos alertas administrativos;
- execução operacional do bootstrap real do primeiro Admin;
- faixas iniciais de vigência;
- significado dos níveis de alerta;
- limites finais do CSV;
- algoritmo da senha temporária;
- retenção futura ou anonimização dos registros do rate limit.

## Precisam ser resolvidas antes de novas migrations no public

- shadow database separado;
- confirmação do schema de destino;
- revisão do SQL em banco descartável;
- política de comunicação entre desenvolvedores;
- backup do ambiente compartilhado.

## Precisam ser resolvidas antes do Auth

- revogação efetiva de sessões de outro usuário;
- sincronização do e-mail local;
- tratamento de troca de e-mail no Supabase Auth;
- enforcement técnico do uso único da senha temporária.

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

O teste real do autocadastro também depende do módulo RH/DP possuir funcionários
ativos com CPF. A sequência aprovada começa pelo bootstrap do Admin, seguido de
login, proteção de rotas, dashboard, RH/DP e carga de funcionários.
