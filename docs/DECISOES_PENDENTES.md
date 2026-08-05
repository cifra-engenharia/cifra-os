# Decisões pendentes

## Não bloqueiam o schema 0001 e 0002

- provedor e fluxo dos alertas administrativos;
- fluxo interno para criação e administração futura de contas;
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

O primeiro Admin foi criado em 31/07/2026 e o mecanismo CLI foi encerrado. Login,
logout, proteção inicial de rotas privadas, layout autenticado e dashboard inicial
estão implementados. Métricas, atalhos e navegação dos módulos aguardam a
implementação de cada área. O teste real do autocadastro continua dependendo do
módulo RH/DP possuir pessoas com CPF e vínculo empregatício ativo.
