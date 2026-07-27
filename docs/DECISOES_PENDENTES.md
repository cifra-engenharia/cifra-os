# Decisões pendentes

## Não bloqueiam o schema 0001 e 0002

- provedor e fluxo dos alertas administrativos;
- criação da primeira conta Admin;
- faixas iniciais de vigência;
- significado dos níveis de alerta;
- limites finais do CSV;
- algoritmo da senha temporária;
- valores do rate limit.

## Precisam ser resolvidas antes de aplicar migrations

- URLs dos bancos;
- shadow database separado;
- confirmação do schema de destino;
- revisão do SQL em banco descartável;
- política de comunicação entre desenvolvedores;
- backup do ambiente compartilhado.

## Precisam ser resolvidas antes do Auth

- compensação quando sign-up funciona e app metadata falha;
- revogação efetiva de sessões de outro usuário;
- sincronização do e-mail local;
- tratamento de troca de e-mail no Supabase Auth;
- enforcement técnico do uso único da senha temporária.
