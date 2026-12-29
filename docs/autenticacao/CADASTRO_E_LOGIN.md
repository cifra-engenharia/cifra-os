# Cadastro público, login e estados do usuário

## Alinhamento dos formulários

Login e cadastro usam o mesmo espaçamento entre a marca e o título.
Em telas de computador com pouca altura, as margens diminuem para acomodar
as ações. As mensagens de validação podem aumentar a altura da página.

## Carrossel institucional

Em `/login` e `/cadastro`, o formulário vem primeiro no celular. Os três
primeiros slides duram cinco segundos cada. O quarto dura dez segundos
e exibe dois trios de cinco segundos, sem áudio. A linha amarela sob o indicador
ativo acompanha a pausa e a retomada. Selecionar um dos três primeiros slides
pausa a rotação. Entrar no quarto pelas setas ou pelo indicador inicia o vídeo
e retoma a rotação. Com movimento reduzido, a reprodução exige acionamento manual.

O mapa em `public/images/cifra-nordeste.svg` destaca PI, PE, AL e SE.
O segundo slide reúne as 29 marcas da seção “Nossos principais clientes” do
[site da Cifra](https://cifraengenharia.com.br/), sem repetir as versões de
celular e computador. As imagens otimizadas ficam em `public/images/clientes/`.
Para atualizar a lista, edite `clients` em
`src/modules/auth/components/institutional-carousel.tsx` e mantenha o nome
de cada arquivo igual ao identificador da marca, com extensão `.webp`.

O terceiro slide mantém as 12 ilustrações da equipe.

O quarto slide usa um único compilado
de até seis vídeos em `public/videos/cifra-engenharia.mp4` (1080 × 640),
com capa de mesmo nome em WebP e máscaras em `public/videos/trio.svg`.
O navegador só solicita o MP4 ao reproduzir o slide. Não há conexão com
o Instagram.

## Autocadastro

Em `/cadastro`, o visitante informa o nome completo (obrigatório), o e-mail
`@cifraengenharia.com.br`, a senha, a confirmação e o estado de lotação
(Pernambuco, Alagoas, Sergipe ou Piauí). O nome e a UF declarada são guardados
na pendência e copiados para a conta na confirmação. Um reenvio preserva os
dados da solicitação original. O e-mail é normalizado em minúsculas e a senha
segue a política administrativa vigente, cujo mínimo é de oito caracteres. O
servidor valida também o domínio e a igualdade das senhas antes de chamar o
Supabase Auth.

A solicitação usa somente o e-mail para identificar uma pendência. O fluxo
preserva registros e vínculos existentes. Novos cadastros ficam com
`funcionario_id` vazio e podem receber perfis independentemente de vínculo com o RH.

## Pendência e confirmação

- Existe até uma pendência aberta por e-mail, com validade de 24 horas.
- Novo envio com pendência aberta e associada ao Auth reserva um reenvio.
  São permitidos até três reenvios por janela de 24 horas. O envio inicial
  fica fora da contagem.
- Uma solicitação enquanto o primeiro cadastro está em andamento ou para um
  e-mail já registrado responde de forma genérica e preserva a conta.
- As mudanças de estado `PENDENTE → CONFIRMADO`, `EXPIRADO` ou `FALHA`
  preservam o histórico e são auditadas na mesma transação.
- Falha de reenvio pode restaurar a reserva se a versão da pendência seguir
  igual. Falha na criação ou na gravação do metadado admite compensação
  somente para uma conta comprovadamente criada na tentativa.

A aplicação comprova a criação com um identificador temporário
(`user_metadata.signup_nonce`) e registra `app_metadata.cadastro_publico_email`
pelo servidor. A confirmação usa `verifyOtp` na rota `/auth/confirm`. Novos
cadastros exigem um cookie assinado, vinculado à pendência original. Abra o link
no navegador que iniciou o cadastro. A prova vence em 24 horas e o reenvio não
autoriza outro navegador. Procure o setor responsável se perdeu o acesso ao
navegador original ou deixou a prova vencer. Configure
o SMTP, a Site URL, as Redirect URLs e o template **Confirm signup** no Supabase
do ambiente autorizado. O template usa:

```text
{{ .RedirectTo }}&amp;token_hash={{ .TokenHash }}&amp;type=email
```

`RedirectTo` é a URL de `/auth/confirm` com o parâmetro `cadastro` emitido pela
aplicação. A lista de redirecionamentos do Supabase precisa aceitar essa URL.
Links legados emitidos sem esse parâmetro continuam válidos para pendências
com funcionário.

A interface direciona para `/cadastro/verifique-seu-email` após o envio.
A confirmação passa por `/acesso-pendente` para criar o usuário local regular.
Com a concessão automática habilitada, um novo autocadastro por e-mail recebe
**Portais básicos** se o perfil estiver ativo e sem permissões de módulos. A
conta entra direto no catálogo, com acesso aos portais ativos vinculados ao
perfil. Sem perfil elegível ou com a concessão desligada, a conta fica em
`AGUARDANDO_ACESSO`. Veja o [roteiro de implantação](../modulos/gti/IMPLANTACAO_PORTAIS_BASICOS.md)
para habilitar a concessão em produção.

Ao criar a conta confirmada, o sistema avisa pelo sininho e por e-mail cada
pessoa autorizada a atribuir perfis. O aviso inclui nome e e-mail e pede a
liberação dos acessos. Isso vale também para quem recebeu **Portais básicos**.
Reenviar o link, repetir a confirmação ou entrar novamente não gera outro aviso.
Após a confirmação da transação, o servidor agenda a primeira tentativa para
logo após a resposta da página, sem fazer o usuário esperar pelo e-mail.
A [fila de notificações](../modulos/admin/NOTIFICACOES.md) mantém as entregas
pendentes para recuperação a cada cinco minutos. Esse fluxo é independente
do e-mail de confirmação do Supabase.

Uma inconsistência leva a `/auth/confirmacao-invalida` e encerra a sessão atual.
Mais detalhes em [Bootstrap e sessão](BOOTSTRAP_E_SESSAO.md).

## Login

Contas regulares sem lotação, inclusive as criadas antes da mudança, informam
a UF antes de abrir a primeira tela privada após a autorização da sessão.
A seleção inicial é registrada em auditoria e permanece na conta.
Admin conserva a navegação em todos os estados.

O login passa por Server Action, chama `signInWithPassword` e valida a identidade
com `getClaims()`. O Admin ativo e os usuários regulares ativos com identidade
consistente seguem para `/portais`. Quem aguarda perfil segue para `/acesso-pendente`.
O primeiro perfil ativo libera o acesso. A remoção do último perfil ativo
retorna o usuário a `AGUARDANDO_ACESSO`. A inativação exige decisão administrativa,
e usuários inativos permanecem bloqueados.

O proxy renova a sessão. A autorização ocorre no backend e o logout encerra
a sessão atual. O cadastro público cria somente contas regulares.

## Perfil após a confirmação

O autocadastro sem funcionário mantém as iniciais como avatar. A ativação da foto depende de vínculo no RH. A troca voluntária de senha requer a senha atual e segue o [fluxo de operações críticas](../modulos/admin/OPERACOES_CRITICAS.md#troca-de-senha-do-próprio-perfil).
