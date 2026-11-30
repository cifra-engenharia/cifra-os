# Vínculo entre cadastro, pendência e funcionário

O autocadastro por e-mail cria uma pendência sem funcionário. O backend associa
o identificador verificado da conta no Supabase Auth à pendência. A confirmação
exige a identidade corporativa autenticada, a pendência correspondente e o
metadado confiável `app_metadata.cadastro_publico_email: true`. O primeiro
acesso cria a conta local sem vínculo com o RH e com acesso pendente até a
atribuição de um perfil ativo pelo administrador.

As pendências e contas criadas no fluxo anterior conservam `funcionario_id`.
Para essas identidades, o backend continua validando a correspondência com
`app_metadata.funcionario_id` e confere o vínculo empregatício ativo ao
confirmar ou concluir a pendência. Contas administrativas manuais seguem
seu contrato de criação e vínculo existente.

Veja [Cadastro e login](CADASTRO_E_LOGIN.md) e
[Contrato de app metadata](APP_METADATA_FUNCIONARIO.md).
