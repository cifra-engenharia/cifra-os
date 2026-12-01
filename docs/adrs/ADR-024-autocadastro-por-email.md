# Autocadastro por e-mail corporativo

## Status

Aceito em 30/11/2026. Substitui a
[ADR-004](ADR-004-autocadastro-publico.md).

## Decisão

O visitante informa e-mail corporativo, senha e confirmação. A confirmação do
endereço no Supabase Auth comprova acesso à caixa de entrada. A conta pode
receber o perfil **Portais básicos** na confirmação, conforme a configuração
do ambiente e a elegibilidade do perfil. As demais contas aguardam a atribuição
do primeiro perfil ativo por um administrador.

As novas pendências e contas regulares do autocadastro dispensam o vínculo com
o RH. A migração torna opcional o funcionário na pendência e ajusta a restrição
de usuários, mantendo a exigência de que contas Admin tenham o campo vazio.
Registros existentes conservam seus vínculos e sua validação.

O backend associa a pendência ao identificador verificado no Supabase Auth e
grava um metadado de origem em `app_metadata`. A criação local ocorre somente
depois da confirmação. A política de senha, a auditoria e o controle de acesso
por perfis continuam centralizados nos serviços existentes.

Para impedir que o titular confirme uma conta cuja senha foi escolhida por
outra pessoa, o link precisa ser aberto no navegador que iniciou o cadastro.
Se a gravação falhar depois da validação do link, a retomada usa uma prova
distinta, vinculada à sessão devolvida pelo Supabase.

O fluxo e os controles estão em [Cadastro e login](../autenticacao/CADASTRO_E_LOGIN.md).
