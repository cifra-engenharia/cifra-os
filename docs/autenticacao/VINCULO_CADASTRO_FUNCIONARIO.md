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

## Gerenciar o vínculo após o cadastro

Em **Administração → Usuários → Detalhes**, quem tem `admin.usuarios.editar`
pode vincular um funcionário disponível a uma conta regular, trocar o vínculo
ou confirmar a desvinculação. A operação preserva perfis, status, e-mail e
cadastros do RH. A conta Admin permanece sem vínculo. A versão do usuário
impede sobrescrever uma alteração mais recente e o índice único impede que
duas contas compartilhem o mesmo funcionário.

O servidor registra na auditoria os identificadores anterior e novo na mesma
transação da atualização. Também sincroniza o vínculo no Supabase Auth.
Se a transação falhar após o envio, tenta restaurar o estado anterior no Auth.
Em caso de falha de comunicação, confira ambos os registros antes de repetir.
Uma sessão com o vínculo antigo pode exigir novo login.

Veja [Cadastro e login](CADASTRO_E_LOGIN.md) e
[Contrato de app metadata](APP_METADATA_FUNCIONARIO.md).
