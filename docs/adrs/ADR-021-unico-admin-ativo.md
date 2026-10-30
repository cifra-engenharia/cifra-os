# Único Admin ativo

## Status

Aceito.

## Decisão

Podem existir Admins históricos inativos, mas apenas uma conta Admin pode estar ATIVA.

O bootstrap inicial usou verificação prévia, advisory transaction lock, nova
verificação dentro da transação e o índice parcial `uq_usuarios_admin_ativo` como
proteção final contra concorrência. Esse mecanismo CLI foi encerrado após a
criação do primeiro Admin.

## Substituição — aprovada em 29/09/2026 (DAN-41)

Contrato implementado e validado com Auth local real na DAN-41, aguardando
aprovação da entrega:

- Somente o Admin atual inicia a substituição; recuperação de acesso permanece
  no fluxo DAN-38.
- Preparar conta administrativa separada, com e-mail corporativo exclusivo,
  sem funcionário e sem perfis. A conta regular do sucessor não é alterada.
- A candidatura não tem poderes de Admin nem acesso operacional. Seu primeiro
  acesso fica restrito à criação da senha definitiva e confirmação da posse.
- Usar credencial temporária conforme DAN-39, exibida uma vez ao responsável
  e repassada fora do sistema, sem envio por e-mail.
- Somente depois da senha definitiva e confirmação do sucessor, ativar o novo
  Admin e inativar o anterior em uma transação local. O anterior fica como
  Admin histórico inativo e perde acesso à aplicação; não vira usuário regular.
- Falha ou expiração antes da conclusão mantém o Admin atual ativo.
- Preservar exatamente um Admin ativo nos estados confirmados do banco, com
  concorrência e confirmações repetidas/obsoletas controladas.

O Auth prepara a nova identidade e senha; a autorização administrativa continua
no backend e banco local. Preparar a identidade no Auth não promove o candidato.
Falhas parciais exigem estado persistido para retomada, compensação e pendência.
A candidatura e suas sessões possuem persistência própria, sem liberar contas
Admin inativas. Índice único e trigger diferido impedem confirmar dois ou zero
Admins depois da criação inicial. A consulta do trigger usa o schema da tabela
afetada. A troca e sua auditoria compartilham uma transação.

Fluxo e situação da validação: [Substituição do Admin](../autenticacao/SUBSTITUICAO_ADMIN.md).
Consistência externa: [ADR-027](ADR-027-consistencia-substituicao-admin.md).
