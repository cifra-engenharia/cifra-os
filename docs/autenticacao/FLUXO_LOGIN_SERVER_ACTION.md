# Fluxo de login por Server Action

## Entrada

```text
email
senha
```

## Etapas

1. validar o formulário;
2. autenticar no Supabase Auth;
3. criar ou atualizar a sessão segura;
4. executar bootstrap local quando necessário;
5. verificar o status do usuário;
6. verificar `troca_senha_obrigatoria`;
7. resolver Admin ou permissões de perfis ativos;
8. redirecionar.

## Redirecionamentos

```text
AGUARDANDO_ACESSO
→ /acesso-pendente

INATIVO
→ encerrar sessão e exibir acesso bloqueado

troca_senha_obrigatoria = true
→ /trocar-senha-obrigatoria

ATIVO com permissões
→ primeira rota autorizada
```

## Restrições

- não realizar login comum diretamente pelo Supabase Client;
- não confiar apenas em middleware;
- services protegidos validam autorização;
- não expor mensagens que facilitem enumeração.
