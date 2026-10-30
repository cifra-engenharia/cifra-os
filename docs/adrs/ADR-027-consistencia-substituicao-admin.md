# Consistência da substituição do Admin entre Auth e banco

## Status

Aceito no plano da DAN-41, com autorização específica de implementação em
30/10/2026. Aplicação em ambiente compartilhado depende da aprovação da entrega.

## Decisão

Persistir candidatura fora de `Usuario`. A autorização operacional continua no
banco local. O Auth prepara identidade e senha, sem promover a candidatura.
Somente a transação local final troca o Admin ativo e registra auditoria.

Persistir intenção e identificadores antes de chamadas externas, versões,
reserva de execução e contadores limitados. Reservar o UUID Auth na preparação e
vinculá-lo a marcador administrativo exclusivo. Conferir esse vínculo antes de
adotar resultado ou excluir identidade. Nunca reconciliar somente por e-mail.

Resultado externo incerto não autoriza escrita concorrente ou nova tentativa
cega. Para senha, gravar um UUID de tentativa no Auth junto com a atualização e
conferir o marcador antes de outra escrita. Não guardar senha definitiva.
Ausência após criação incerta conserva o bloqueio até obter prova do resultado.

Falha local antes da conclusão preserva o Admin atual. Cancelamento/expiração
revogam acesso restrito e excluem somente a identidade própria. Inconsistência
mantém operação aberta e pendência crítica idempotente. A manutenção é
autenticada e limitada à operação; reconciliação geral pertence à DAN-47.

## Consequências

Não há transação distribuída. Estados intermediários e respostas perdidas são
tratados explicitamente, mantendo o acesso fechado. Esgotar tentativas ou não
conseguir provar o resultado externo exige conferência, sem sacrificar o Admin
ativo. Um índice parcial e trigger diferido protegem a cardinalidade local.

Fluxo, limites, estados, migrations e validação estão em
[Substituição do Admin](../autenticacao/SUBSTITUICAO_ADMIN.md).
