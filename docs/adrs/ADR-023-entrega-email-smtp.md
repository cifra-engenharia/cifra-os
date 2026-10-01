# ADR-023 — Entrega de e-mail por SMTP

Status: decisão aprovada em 28/09/2026; ainda não implementada.
Issue: DAN-57.

## Contexto

A empresa já utiliza HostGator/cPanel. A aplicação será inicialmente hospedada
na Vercel. Avisos obrigatórios devem sobreviver a interrupções sem depender
de processos permanentes na aplicação.

## Decisão

- Usar Nodemailer com SMTP HostGator e uma conta dedicada, com conexão segura
  na porta 465 e servidor informado pelo cPanel.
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

## Consequências e limites

Idempotência local evita duplicação por concorrência e reprocessamento.
SMTP não oferece garantia de envio exatamente uma vez; Message-ID não garante
deduplicação. ENVIADA representa aceitação pelo SMTP, não entrega na caixa.
Destinatários e identidade da entrega são preservados entre tentativas.
Falhas definitivas e resultados incertos alimentam o tratamento da DAN-56;
a DAN-57 não depende da interface posterior de reenvio manual.

Nodemailer será uma nova dependência na implementação. Esta decisão não instala
bibliotecas, configura contas/agendamentos, envia mensagens ou altera o SMTP
do Supabase Auth. DAN-53 não é dependência obrigatória deste contrato.

Antes da produção, confirmar conta/remetente, host, autenticação e limites
do plano HostGator, configurar o agendador e testar conexão/entrega a partir
da Vercel. Definir e documentar os limites configuráveis de retry no planejamento
técnico conforme o SMTP real; os números sugeridos para Resend não foram
aprovados como contrato HostGator. Custo adicional zero depende das franquias
e contratos existentes, não constitui garantia da arquitetura.
