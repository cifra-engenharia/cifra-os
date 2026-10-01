# Módulo Administrador

Responsabilidades:

- visualizar usuários;
- ativar e inativar usuários;
- atribuir e remover perfis;
- criar e manter perfis;
- associar permissões;
- configurar destinatários de alertas;
- visualizar auditoria administrativa;
- tratar alertas de vínculo empregatício encerrado com usuário ativo.

## Usuários

A criação manual exige `admin.usuarios.criar` no backend. O Admin informa um
funcionário existente, e-mail do domínio `cifraengenharia.com.br` e um perfil
ativo opcional. Funcionário já vinculado e e-mail em uso são rejeitados.
Usuários criados são `REGULAR`: começam `ATIVO` com perfil ou
`AGUARDANDO_ACESSO` sem perfil. O Supabase Auth recebe uma senha interna
aleatória, e-mail confirmado e `app_metadata.funcionario_id`.

A senha temporária segue a política da ADM-012. Somente seu HMAC é persistido;
o texto aparece uma vez após a transação local registrar usuário, perfil,
credencial e auditoria. Uma falha local aciona exclusão definitiva da
identidade Auth. Se a exclusão falhar, uma auditoria técnica sanitizada com
`requestId` registra a inconsistência para reconciliação, sem credenciais ou
erros brutos do provedor. A credencial nunca é retornada em falhas.

A consulta administrativa de usuários exige
`admin.usuarios.visualizar` tanto na rota quanto na API. Ela permite combinar
filtros por nome/e-mail, status, tipo, perfil e funcionário, com paginação.
As ações exibidas são calculadas a partir das permissões efetivas; mutações
permanecem nas capacidades específicas do módulo.

O detalhe de um usuário é aberto em drawer lateral sem remover a listagem e
também exige `admin.usuarios.visualizar` no endpoint. Ele apresenta cadastro,
vínculo, status, tipo, perfis, permissões efetivas, situação da senha
temporária e histórico administrativo. Usuários inexistentes recebem resposta
controlada, sem expor informações internas.

O último login ainda não é persistido pelo modelo local atual. A DAN-65 teve
seu contrato aprovado em 29/09/2026: guardar no banco local somente a data/hora
do último login que liberou acesso operacional ao ERP. Entrada restrita com
senha temporária e renovação de sessão não contam. Sem dado anterior, mostrar
“Indisponível”, sem reconstruir histórico. A consulta preserva as permissões
atuais da listagem e do detalhe. Esse contrato ainda aguarda implementação.

A visão operacional de logs da DAN-60 terá acesso exclusivo do Admin, validado
no backend, conforme aprovação de 29/09/2026. A fonte consultável dos eventos
sanitizados ainda está em avaliação; nenhum serviço foi selecionado.

O acesso é autorizado no servidor. A entrada do módulo requer
`admin.dashboard.visualizar`; cada área administrativa também exige a permissão
específica correspondente.

## Alteração administrativa de e-mail — decisão aprovada em 28/09/2026

Contrato da DAN-35, ainda a implementar:

- Admin ou usuário com `admin.usuarios.editar` pode alterar o e-mail de conta
  regular; a conta Admin fica fora deste fluxo.
- O novo e-mail deve ser válido, globalmente único e pertencer ao domínio
  corporativo `cifraengenharia.com.br`, seguindo a criação manual.
- Exibir endereço anterior e novo e exigir confirmação do responsável pela
  alteração. A troca é administrativa direta, sem links de confirmação nos
  endereços antigo e novo; não comprova posse da caixa pelo destinatário.
- Sincronizar Supabase Auth e banco local, com retry e idempotência. A escrita
  local e sua auditoria permanecem consistentes; falha parcial exige tentativa
  de compensação.
- Encerrar os acessos existentes na aplicação e exigir novo login com o novo
  e-mail. A garantia é aplicada pelo backend; invalidação global de tokens no
  provedor não faz parte da garantia aprovada.
- Se a compensação falhar e a inconsistência persistir, registrar pendência
  crítica e bloquear o acesso da conta afetada e novas trocas de e-mail até
  reconciliação. Preservar estado suficiente para retomada sem duplicação.

Auditar e-mail anterior, novo, executor e resultado sem expor credenciais.
A reconciliação posterior pertence à DAN-47; este contrato não autoriza
alterar e-mail do Admin nem depende do card cadastral DAN-32, cancelado.

## Notificações — decisão aprovada em 28/09/2026

Contrato da DAN-55, ainda a implementar:

| Evento | Destinatários e canais | Regra |
| --- | --- | --- |
| Recuperação do acesso do Admin realizada | O próprio Admin, no ERP e por e-mail | Aviso obrigatório e crítico, sem senha temporária, token ou credencial. |
| Vínculo encerrado com usuário ativo | Admin no ERP; lista configurada pelo Admin por e-mail | Aviso obrigatório e pendência para avaliar o acesso, mesmo que o envio funcione. |

Os avisos obrigatórios não podem ser desativados. Destinatários são congelados
na criação; novas tentativas preservam os destinatários originais. Após esgotar
as tentativas de envio, registrar pendência administrativa. Reprocessar a mesma
ocorrência não pode duplicar avisos ou pendências.

O encerramento do vínculo não inativa automaticamente o usuário: o Admin avalia
e decide, conforme [fluxo de alerta](ALERTA_FUNCIONARIO_INATIVO.md).

A DAN-54 entrega a base interna, a DAN-55 define a política, a DAN-57 entrega
e repete envios e a DAN-56 trata falhas e reenvio manual. A recuperação do Admin
(DAN-38) depende também da DAN-57. A entrega foi aprovada com Nodemailer,
SMTP HostGator/cPanel e cron-job.org a cada 5 minutos, mantendo pendências
no banco e resultados incertos para conferência, sem retry automático.
Detalhes e validações de produção estão na
[ADR-023](../../adrs/ADR-023-entrega-email-smtp.md).
A implementação dos fluxos e a atribuição do evento de RH continuam pendentes.

## Configurações

As configurações administrativas usam um catálogo tipado e controlado pelo
código. A interface não cria chaves livremente: ela apresenta as definições
publicadas pelos módulos, aplica o valor padrão quando não existe sobrescrita e
autoriza cada alteração pela permissão declarada na própria definição.

Valores sobrescritos possuem controle de versão e são gravados na mesma
transação da auditoria. Tipos, limites, fluxo de consumo e persistência estão
descritos em [Configurações administrativas tipadas](CONFIGURACOES.md).
