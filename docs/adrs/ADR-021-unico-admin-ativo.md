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

Contrato ainda não implementado:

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
A modelagem da candidatura/sessão restrita será definida no planejamento da
DAN-41, sem liberar genericamente contas Admin inativas nem presumir novo enum.
Auditoria e pendências dependem das DAN-42 e DAN-45.
