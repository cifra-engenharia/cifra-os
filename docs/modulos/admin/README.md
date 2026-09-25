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

A criação manual exige `admin.usuarios.criar` no backend. O Admin informa um
funcionário existente, e-mail do domínio `cifraengenharia.com.br` e um perfil
ativo opcional. Funcionário já vinculado e e-mail em uso são rejeitados.
Usuários criados são `REGULAR`: começam `ATIVO` com perfil ou
`AGUARDANDO_ACESSO` sem perfil. O Supabase Auth recebe uma senha interna
aleatória, e-mail confirmado e `app_metadata.funcionario_id`.

A senha temporária segue a política da ADM-012. Somente seu HMAC é persistido;
o texto aparece uma vez após a transação local registrar usuário, perfil,
credencial e auditoria. Uma falha local aciona exclusão definitiva da
identidade Auth. Se a exclusão falhar, uma auditoria técnica sanitizada com
`requestId` registra a inconsistência para reconciliação, sem credenciais ou
erros brutos do provedor. A credencial nunca é retornada em falhas.

A consulta administrativa de usuários exige
`admin.usuarios.visualizar` tanto na rota quanto na API. Ela permite combinar
filtros por nome/e-mail, status, tipo, perfil e funcionário, com paginação.
As ações exibidas são calculadas a partir das permissões efetivas; mutações
permanecem nas capacidades específicas do módulo.

O detalhe de um usuário é aberto em drawer lateral sem remover a listagem e
também exige `admin.usuarios.visualizar` no endpoint. Ele apresenta cadastro,
vínculo, status, tipo, perfis, permissões efetivas, situação da senha
temporária e histórico administrativo. Usuários inexistentes recebem resposta
controlada, sem expor informações internas.

O último login não é persistido pelo modelo local atual. Por isso, a consulta
o apresenta como indisponível até que exista um contrato aprovado para integrar
esse dado do provedor de autenticação ou da auditoria.

O acesso é autorizado no servidor. A entrada do módulo requer
`admin.dashboard.visualizar`; cada área administrativa também exige a permissão
específica correspondente.

## Configurações

As configurações administrativas usam um catálogo tipado e controlado pelo
código. A interface não cria chaves livremente: ela apresenta as definições
publicadas pelos módulos, aplica o valor padrão quando não existe sobrescrita e
autoriza cada alteração pela permissão declarada na própria definição.

Valores sobrescritos possuem controle de versão e são gravados na mesma
transação da auditoria. Tipos, limites, fluxo de consumo e persistência estão
descritos em [Configurações administrativas tipadas](CONFIGURACOES.md).
