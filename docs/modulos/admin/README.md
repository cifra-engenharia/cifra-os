# Módulo Administrador

Responsabilidades:

- visualizar usuários;
- ativar e inativar usuários;
- atribuir e remover perfis;
- criar e manter perfis;
- associar permissões;
- configurar destinatários de alertas;
- visualizar auditoria administrativa;
- tratar alertas de vínculo empregatício encerrado com usuário ativo.

## Usuários

A consulta administrativa de usuários exige
`admin.usuarios.visualizar` tanto na rota quanto na API. Ela permite combinar
filtros por nome/e-mail, status, tipo, perfil e funcionário, com paginação.
As ações exibidas são calculadas a partir das permissões efetivas; mutações
permanecem nas capacidades específicas do módulo.

O último login não é persistido pelo modelo local atual. Por isso, a consulta
o apresenta como indisponível até que exista um contrato aprovado para integrar
esse dado do provedor de autenticação ou da auditoria.

O acesso é autorizado no servidor. A entrada do módulo requer
`admin.dashboard.visualizar`; cada área administrativa também exige a permissão
específica correspondente.
