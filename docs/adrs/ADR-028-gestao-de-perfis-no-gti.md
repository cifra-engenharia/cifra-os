# Gestão de perfis no GTI

## Status

Aceito para a entrega local do GTI.

## Decisão

O GTI é o ponto de entrada para cadastrar perfis, editar suas permissões
e atribuí-los a usuários. Também administra o conteúdo, a publicação e o
acesso aos portais. Administração controla o cadastro e a situação dos
usuários. A ação **Gerenciar perfis** reutiliza o editor e a API do GTI
em um diálogo sobre a lista administrativa. O cadastro administrativo
continua aceitando o perfil inicial de um usuário.

A transferência preserva os IDs, os códigos `admin.perfis.*` e
`admin.usuarios.gerenciar_perfis` e os serviços de autorização, versões,
prévia de impacto e auditoria. As rotas administrativas legadas de
escrita delegam às mesmas operações que as rotas GTI. O endereço antigo
da tela de perfis redireciona para o GTI com a permissão de consulta.

As concessões de acesso a portais referenciam o perfil já existente.
Na consulta operacional, um portal ativo tem de estar no local acessado
e o usuário regular precisa de pelo menos um perfil ativo concedido.
O Admin pode consultá-lo sem essa concessão. A autorização é conferida
no servidor em cada entrada protegida.

## Referências

- [Gestão de portais](../modulos/gti/README.md)
- [Gerenciamento de perfis](../modulos/admin/PERFIS.md)
