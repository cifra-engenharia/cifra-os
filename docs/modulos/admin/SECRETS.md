# Secrets — base criptográfica DAN-52 e gestão SMTP DAN-53

## Gestão administrativa da senha SMTP

A DAN-53 acrescenta o catálogo `/administracao/secrets`, acessível pela opção
**Secrets** da sidebar, com a senha SMTP em `/administracao/secrets/smtp` e GET/POST em
`/api/administracao/secrets`. Todas as consultas e mutações exigem
`admin.secrets.gerenciar` no servidor. A API projeta somente nome, tipo,
status, versões, datas, ativação e responsável. Não há operação de revelação
de senha, hash ou envelope. Respostas são privadas e `no-store`. O formulário
limpa a senha ao enviar e ao concluir, sem persistência em caches ou storage.

O responsável aparece pelo nome do funcionário vinculado, sem expor seu UUID
no DTO. Contas Admin sem vínculo aparecem como **Administrador**; outras contas
sem vínculo, como **Usuário sem vínculo**. O catálogo lista somente credenciais
com gestão aprovada; nesta entrega, somente a senha SMTP.

A chave `notificacoes.smtp.senha` tem leitor interno exclusivo
`notificacoes.entrega` e nenhum escritor genérico. Host, usuário, remetente,
segredo do agendador e chaves mestras continuam na configuração existente.

Cadastro e substituição verificam TLS e autenticação com `verify()` do
Nodemailer, porta 465, certificado verificado, TLS mínimo 1.2 e autenticação
obrigatória. Não enviam mensagem. O prazo total é dez segundos e o socket é
encerrado ao terminar. Só há gravação depois de sucesso; falha preserva a
versão anterior. Nenhuma transação fica aberta durante a comunicação SMTP.

Revalidação com resposta 535 ao comando AUTH bloqueia a versão. Falhas de
rede, respostas temporárias ou inconclusivas preservam o estado. Sucesso
recupera a versão bloqueada. Não há expiração por tempo. Erros de destinatário
ou conteúdo durante entrega não invalidam a credencial.

`0026_gestao_smtp` adiciona `secret_gestao` e `secret_versoes`, com RLS sem
policies. O envelope atual continua em `secrets`. Substituição sobrescreve o
envelope e arquiva somente metadados; `cadastroCreatedAt` no histórico designa
a criação do cadastro original. `versao` muda na substituição; `revisao` muda
em toda mutação conclusiva. Lock por chave e conferência de revisão rejeitam
escritas concorrentes. Persistência e auditoria protegida são atômicas.

Ativar exige confirmação explícita e versão validada. Antes da ativação,
permanece a senha da variável existente; depois, usa-se exclusivamente a
administrada. Falha de banco, criptografia ou bloqueio impede iniciar envio,
sem retorno à fonte antiga. Cada tentativa resolve a credencial e confirma a
revisão sob o mesmo lock da gestão ao registrar seu início. Mudança nesse
intervalo impede consumir a tentativa. Tentativa já iniciada pode concluir
com a versão capturada. Não há desativação automática nem exclusão na UI.

Referência: [verificação SMTP do Nodemailer](https://nodemailer.com/smtp).

## Base criptográfica da DAN-52

## Contrato e armazenamento

O serviço é exclusivo do servidor (`server-only`), sem rota HTTP, Server Action
ou interface para revelar valores. Secrets ficam em `secrets`, separados das
configurações comuns: estas retornam e auditam seus valores escalares.

Cada criação gera uma DEK aleatória de 32 bytes (chave para aquele valor).
AES-256-GCM cifra o texto UTF-8 com nonce aleatório de 12 bytes e tag de 16 bytes.
A chave mestra cifra a DEK usando outro nonce e outra tag, com os mesmos tamanhos.
O formato 1 persiste somente:

- UUID, chave lógica única e data de criação;
- `format_version` e `key_version`;
- `ciphertext`, `nonce`, `auth_tag`;
- `wrapped_dek`, `dek_nonce`, `dek_auth_tag`.

O AAD (dados autenticados junto com o conteúdo) inclui domínio do sistema,
formato, versão da chave mestra, UUID, chave lógica e finalidade (`value` ou
`dek`). Copiar um envelope para outra identidade ou alterar seu conteúdo causa
falha de autenticação. O texto só é entregue depois de conferir ambas as tags.
O limite técnico é 65.536 bytes UTF-8; string vazia é suportada. Versões de
formato desconhecidas são recusadas, sem tentativa de adivinhar o algoritmo.

A migration aditiva `0015_secrets` cria unicidade, constraints de tamanhos e
versões e RLS sem policies. Não há acesso direto aprovado pela Data API.
O backend continua responsável pela autorização. Aplicação em `public` segue
o [checklist de migrations](../../modelos/CHECKLIST_APLICACAO_MIGRATIONS.md) e
exige autorização operacional. A migration foi validada em `test` e aplicada
em `public` em 07/10/2026, após autorização explícita do usuário e backup local
restrito do histórico de migrations. A conferência confirmou 11 colunas,
11 constraints, RLS sem policies e a tabela vazia, preservando as 26 tabelas
anteriores e os 14 registros existentes do histórico. O Prisma confirmou as
15 migrations em dia. Nenhuma chave real foi provisionada nesta aplicação.

## Autorização e consumo

`src/modules/admin/secrets/secrets.access.ts` declara chaves e consumidores
autorizados, com listas separadas de leitores e escritores. O catálogo inicial
da ADM-026 era vazio; a DAN-53 declara somente a senha SMTP. Novos
serviços devem cadastrar somente as chaves e acessos aprovados em suas issues.
Chave ou consumidor não declarado recebe negação antes de acessar o banco ou
a criptografia. Escrever não concede leitura automaticamente.

`createSecretRuntime()` compõe service, repository Prisma e provedor de chaves.
Serviços internos usam `get(chave, consumidor)` e
`create(chave, valor, consumidor, contexto)`. O consumidor é uma identidade
definida no código do servidor: nunca copiar esse argumento de uma requisição.
O serviço de origem deve autorizar sua operação antes de chamar secrets e não
enviar o valor recuperado a respostas, logs, auditoria ou caches do cliente.
O contrato restringe serviços internos; não substitui autenticação de usuários
nem pretende isolar código malicioso dentro do próprio processo do servidor.

Criação retorna somente UUID e chave lógica. Ela não substitui registros
existentes; gestão administrativa e substituição de valores pertencem à DAN-53.
O contexto contém executor confiável (ou nulo em operação interna) e UUID de
correlação gerado no servidor. Não aceitar esses campos diretamente do cliente.

Criação e auditoria `SECRET / CRIACAO` são atômicas: falha da auditoria desfaz
o registro. Reutiliza-se `writeAdminAudit`, com criticidade `ALTA`, snapshots
`[PROTEGIDO]`, campos alterados `["valor"]` e correlação em `request_id`.
Nem texto puro, chave mestra, DEK pura ou envelope são enviados à auditoria.
Consulta interna não gera evento de escrita.

## Configuração das chaves mestras

Variáveis exclusivas do servidor, sem prefixo `NEXT_PUBLIC_`:

| Variável | Conteúdo |
| --- | --- |
| `SECRETS_ACTIVE_KEY_VERSION` | Identificador ativo para novas gravações, de 1 a 64 caracteres em `A-Z`, `a-z`, `0-9`, `_` ou `-`. |
| `SECRETS_MASTER_KEYS` | Objeto JSON que associa cada versão a uma chave aleatória de exatamente 32 bytes em base64 canônico. |

Estrutura ilustrativa, **sem chave utilizável**:

```text
SECRETS_ACTIVE_KEY_VERSION=v2
SECRETS_MASTER_KEYS={"v1":"<base64 de 32 bytes>","v2":"<base64 de 32 bytes>"}
```

Gerar chaves com um gerador criptográfico seguro e provisioná-las diretamente
na configuração protegida do servidor ou em secret externo. Não usar senha
humana como chave; não salvar chaves em código, banco, comentários ou terminal
compartilhado. Restringir acesso à configuração e aos backups das chaves.
Não há valor padrão nem geração automática de chave em execução.

Configuração ausente, base64 inválido, tamanho incorreto, versão indisponível,
conteúdo adulterado ou erro de persistência gera `Secret indisponível.` sem
erro bruto, causa ou material sensível. Não existe fallback para texto puro.
O provedor carrega somente a versão solicitada; uma leitura antiga não depende
da configuração da versão ativa, mas exige sua própria chave disponível.

## Troca de versão e recuperação

Provisionar uma nova chave sob um identificador novo e preservá-la junto das
anteriores. Alterar a versão ativa afeta somente criações seguintes. Envelopes
existentes continuam sendo lidos pela sua `key_version`; não são recriptografados
nem têm suas DEKs reprotegidas automaticamente. Nunca substituir o material de
uma versão existente por outra chave.

Manter backup protegido e independente do banco para **todas** as versões
referenciadas pelos envelopes. Antes de remover uma chave, confirmar que
nenhum registro depende dela; esta entrega não oferece rotina de remoção ou
rotação. Perder a chave mestra impede recuperar os registros correspondentes.
O backup do banco, sozinho, não permite descriptografia.

Para restaurar, recuperar o banco e provisionar as mesmas versões/material de
chaves na configuração externa. Conferir leitura autorizada com valores
fictícios em ambiente de teste antes de retomar o consumidor real. A recuperação
não registra valores em logs nem modifica as identidades dos registros.

## Evolução e limites de segurança

`SecretKeyProvider` separa obtenção das chaves da criptografia e pode carregar
material de um Secret Manager no servidor. Formato e versão da chave são
contratos persistidos, permitindo evolução explícita. KMS que não exporta
chaves exigirá um adaptador de proteção de DEK e formato correspondente,
aprovados em issue futura. Não há integração KMS, rotação completa, histórico
de valores na base criptográfica. A interface administrativa SMTP é descrita acima.

DEKs e buffers temporários de texto são zerados quando possível; strings
JavaScript, variáveis de ambiente e memória interna do runtime não permitem
garantia de apagamento completo. O texto existe transitoriamente na memória
do consumidor autorizado. Criptografia no banco não protege contra um processo
do servidor comprometido com acesso às chaves. Manter acesso ao processo e às
chaves restrito e não habilitar logging de argumentos ou respostas do serviço.

Implementação segue as APIs de
[criptografia autenticada do Node.js 22](https://nodejs.org/docs/latest-v22.x/api/crypto.html#ciphersetaadbuffer-options).
Decisão arquitetural: [ADR-025](../../adrs/ADR-025-envelope-secrets.md).
