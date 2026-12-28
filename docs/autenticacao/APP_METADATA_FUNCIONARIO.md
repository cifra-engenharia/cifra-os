# Metadados confiáveis da conta

O backend aceita a identidade autenticada do Supabase Auth e confere o e-mail e
o identificador da conta com os registros locais. Contas corporativas do
autocadastro atual levam `app_metadata.cadastro_publico_email: true`, gravado
pelo servidor. A pendência ligada ao `auth_user_id` é necessária para criar o
usuário local. A atribuição de perfil é uma etapa administrativa posterior.

Nas contas com vínculo funcional já existente, `app_metadata.funcionario_id`
continua sendo o UUID confiável do vínculo. O backend confere o metadado com a
pendência ou o usuário local, conforme a operação.

Após uma edição administrativa, `app_metadata.vinculo_administrado: true`
indica que o vínculo atual deve ser validado contra a conta local existente.
Na desvinculação o servidor remove `funcionario_id`. O marcador administrativo
não permite criar usuários, não modifica a pendência histórica e não altera
a informação de origem do autocadastro.

O identificador temporário em `user_metadata.signup_nonce` serve para comprovar
que a criação no Auth corresponde à tentativa recém-iniciada. O servidor
descarta esse identificador após a comprovação. `user_metadata` é editável pelo
usuário e não concede autorização.
