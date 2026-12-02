# Incorporação de usuários

A listagem de Usuários do GTI e da Administração oferece **Incorporar** para quem pode visualizar usuários e tem a permissão `admin.usuarios.incorporar`. A permissão pode ser atribuída no GTI, em **Perfis → Permissões → GTI → Usuários**. A conta especial Admin segue a regra das permissões implícitas e só pode ser acessada diretamente.

A incorporação permite usar uma conta regular ativa e elegível. Uma pessoa que só tem Portais básicos continua com acesso a Portais. Uma conta com permissões administrativas pode ser incorporada para tarefas comuns. Gerenciar perfis e acessos, administrar contas, redefinir credenciais, encerrar sessões e alterar configurações sensíveis exige voltar à conta própria com a permissão correspondente.

Uma barra persistente identifica o e-mail incorporado e oferece **Sair da incorporação**. A incorporação é compartilhada pelas abas da sessão original. Uma sessão separada é independente. O servidor encerra o contexto quando termina a sessão original, a pessoa sai, a permissão é revogada ou a conta incorporada perde a elegibilidade. Restaurar o acesso depois exige iniciar outra incorporação. Para trocar de conta, é preciso encerrar a incorporação em curso.

A autorização e o escopo de dados consideram a conta incorporada. A autenticação original permanece vinculada ao provedor e identifica o executor para auditoria. Cada transição troca o identificador do contexto de acesso. Nas consultas e gravações da tela, o servidor confere esse identificador. Se a incorporação terminar no servidor, a próxima consulta antiga pede uma atualização antes de exibir dados da conta original.

Os históricos existentes mostram o executor real e o e-mail da conta incorporada no registro da ação. A auditoria conserva o ID da conta incorporada separadamente do executor e da entidade afetada. Os registros antigos continuam disponíveis. O e-mail registrado corresponde ao momento da ação.

O catálogo de Portais segue a lotação da conta incorporada. Quando a conta ainda precisa informar o estado, a tela de lotação mantém a barra de incorporação. Ao salvar, a lotação é gravada na conta incorporada e a auditoria registra as duas identidades.
