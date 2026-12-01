# Riscos e controles do autocadastro

- O domínio corporativo é validado no servidor. O link de confirmação do
  Supabase comprova o acesso à caixa de entrada.
- O navegador que iniciou o cadastro recebe uma prova assinada, com validade
  de 24 horas. O servidor valida a prova antes de consumir o link e exige a
  pendência correspondente antes de criar a conta local.
- O cadastro cria uma conta regular. Com a concessão automática habilitada e
  o perfil **Portais básicos** ativo e elegível, a confirmação do e-mail atribui
  esse perfil. Nos demais casos, a conta aguarda atribuição manual. O backend
  verifica as permissões. O cadastro usa o e-mail sem consultar funcionários.
- Respostas do formulário evitam expor se o endereço já tem usuário local.
  Há uma pendência aberta por e-mail e até três reenvios por janela de 24 horas.
  O envio de e-mail também está sujeito aos limites do Supabase.
- Auditorias registram as transições sem incluir senhas, links de confirmação,
  identificadores temporários ou e-mails completos.
- Redirecionamentos usam a origem de `APP_URL` e descartam os parâmetros do link.
  A identidade autenticada é estabelecida com `getClaims()`. Uma inconsistência
  encerra a sessão corrente. Falhas temporárias do banco mantêm a sessão para
  que o sistema tente concluir o cadastro novamente.
- A compensação no Supabase opera somente sobre uma conta comprovadamente
  criada na tentativa. Contas preexistentes são preservadas.
