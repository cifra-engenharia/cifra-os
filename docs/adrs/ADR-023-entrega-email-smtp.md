# ADR-023 — Entrega de e-mail por SMTP

Status: decisão revisada e aprovada em 29/10/2026; operação em produção e
validação externa em 30/10/2026, conforme o registro operacional referenciado.
Issue: DAN-57.

## Contexto

A aplicação será inicialmente hospedada na Vercel. Avisos obrigatórios devem
sobreviver a interrupções sem depender de processos permanentes na aplicação.
A escolha inicial de HostGator/cPanel (28/09/2026) passou por uma proposta
Google/Gmail em 29/10/2026. Depois do teste real e da confirmação de recebimento,
o usuário decidiu manter o servidor SMTP já configurado. Essa última decisão
substitui as escolhas específicas de provedor anteriores.

## Decisão

- Usar Nodemailer com o servidor SMTP atualmente configurado e aprovado pelo
  usuário, com conexão segura na porta 465 e certificado validado.
- Exigir host explícito em `NOTIFICACOES_SMTP_HOST`, sem fallback para outro
  provedor. Conta, credencial e remetente ficam nas variáveis privadas. Usar
  credencial exclusiva do aplicativo conforme o provedor permitir. O remetente
  padrão é a conta autenticada; outro endereço exige autorização do provedor.
- Persistir entregas no PostgreSQL antes da primeira tentativa imediata.
- Usar cron-job.org a cada 5 minutos para chamar uma rota protegida no runtime
  Node.js da Vercel e recuperar os envios pendentes cuja tentativa venceu.
- Manter credenciais SMTP e segredo da rota em variáveis privadas da Vercel;
  autenticar o agendador por cabeçalho, sem segredos na URL ou nos logs.
- Processar lotes pequenos, respeitando o limite da função e os 30 segundos
  da chamada do agendador. Controlar concorrência e recuperar trabalho
  interrompido sem depender de temporizadores após a resposta HTTP.
- Repetir falhas temporárias quando houver segurança de não aceitação.
  Resultados incertos ficam para conferência, sem reenvio automático.
- Usar o template institucional escolhido pelo usuário: HTML escapado com
  cabeçalho grafite, botão amarelo para `APP_URL` validada e logo existente por
  CID, junto da alternativa em texto simples. Preservar a mensagem congelada;
  não carregar imagens externas nem receber HTML/anexos do evento.

## Evolução da gestão de credenciais — DAN-53

Antes da ativação explícita da senha administrada, o consumidor usa a variável
existente; depois, usa exclusivamente o secret administrado, sem fallback em
falha. Host, usuário, remetente, segredo do agendador e chaves mestras permanecem
na configuração privada. Contrato vigente em [Secrets](../modulos/admin/SECRETS.md).
Esta evolução não comprova ativação da credencial administrada em produção.

## Consequências e limites

Idempotência local evita duplicação por concorrência e reprocessamento.
SMTP não oferece garantia de envio exatamente uma vez; Message-ID não garante
deduplicação. ENVIADA representa aceitação pelo SMTP, não entrega na caixa.
Destinatários e identidade da entrega são preservados entre tentativas.
Falhas definitivas e resultados incertos alimentam o tratamento da DAN-56;
a DAN-57 não depende da interface posterior de reenvio manual.

Nodemailer integra as dependências da implementação. A DAN-57 usa reserva global
persistida e reservas por entrega de 60 segundos, histórico antes do SMTP e
recuperação incerta quando uma tentativa iniciada perde sua reserva. Resultado,
pendência e auditoria são transacionais. Não há backfill dos eventos anteriores.
O orçamento é de 20 segundos por lote, até cinco entregas sequenciais, e dez
segundos totais por envio, com destruição efetiva do socket TLS. A rota Bearer
privada tem exceção exata no proxy, sem sessão Supabase.

O padrão de retry implementado é três tentativas, com intervalos de cinco e
quinze minutos. A configuração privada aceita uma a três tentativas e intervalos
crescentes de cinco a sessenta minutos, congelados por entrega. Os limites da
conta devem ser conferidos antes da ativação. Contrato e operação estão em
[Notificações](../modulos/admin/NOTIFICACOES.md#entrega-de-e-mail--adm-030--dan-57).

O envio SMTP direto e o fluxo completo com banco local foram validados com
mensagens controladas e recebimento confirmado pelo usuário. O fluxo local
preservou entrega, tentativa e auditoria entre processos, sem reenviar ao repetir
o evento/processamento. O agendamento externo foi configurado e ativado em
30/10/2026 após autorização específica. O usuário autorizou o cadastro do
segredo da rota no cron-job.org ciente da limitação de verificação de
certificados HTTPS informada pela FAQ do serviço.
O SMTP do Supabase Auth não foi alterado. DAN-53 não é dependência obrigatória
deste contrato.

O envio manual pela Vercel foi aceito e recebido pelo usuário. A observação do
cron encontrou chamadas sem processamento na região padrão `iad1`; a região
das funções do projeto foi alterada para `gru1` e o mesmo código republicado,
com autorização específica. A primeira chamada agendada seguinte entregou a
mensagem antes pendente, sem aquecimento manual. Datas, resultados, limites e
conferência de duplicação ficam no registro de
[validação operacional](../modulos/admin/NOTIFICACOES.md#banco-e-validação-operacional).

O usuário autorizou a validação manual na produção existente, com dados
sintéticos e envio controlado; testes automatizados continuam restritos ao
Docker local. Não foi provisionado outro ambiente para o ensaio. Migrations,
Git, configuração externa e publicação seguem suas autorizações próprias.
O código mantém processamento desligado por padrão; a produção existente usa
`NOTIFICACOES_EMAIL_ATIVO=true` por decisão explícita do usuário.
