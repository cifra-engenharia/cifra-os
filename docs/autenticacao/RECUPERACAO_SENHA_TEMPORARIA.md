# Recuperação com senha temporária

## Usuário comum

Somente Admin pode iniciar a redefinição.

Fluxo:

```text
Admin abre o usuário
→ clica em Redefinir senha
→ sistema gera senha temporária
→ atualiza a credencial de autenticação
→ mostra a senha uma única vez
→ Admin copia e repassa fora do sistema
→ usuário entra
→ acesso restrito a /trocar-senha-obrigatoria
→ usuário cria senha definitiva
→ temporária é invalidada
```

## Regras da senha temporária

- validade: 30 minutos;
- um único uso bem-sucedido;
- máximo de 3 tentativas incorretas;
- nova geração invalida a anterior;
- não enviar por e-mail;
- não registrar a senha em auditoria;
- não permitir acesso operacional antes da troca;
- exibir uma única vez ao responsável.

Validade e tentativas são configurações administrativas. A validade é capturada
na emissão, portanto uma alteração alcança somente novas senhas temporárias. O
limite de tentativas é consultado em cada tentativa e alterações alcançam também
as senhas temporárias ativas. Os padrões permanecem 30 minutos e 3 falhas.

## Conta Admin

Existe apenas uma conta Admin.

Usuários autorizados recebem:

```text
Perfil: Recuperação do Admin
Permissão: admin.usuarios.redefinir_senha_admin
```

O perfil permite apenas iniciar a redefinição da conta Admin.

Não permite:

- visualizar usuários;
- alterar perfis;
- visualizar permissões;
- acessar auditoria administrativa;
- acessar outras telas do módulo Administrador.

## Auditoria

Registrar:

- responsável;
- usuário alvo;
- tipo do alvo;
- data e hora;
- expiração;
- invalidação;
- uso bem-sucedido;
- quantidade de tentativas falhas.

Nunca registrar a senha temporária.


## Revogação de sessões

Ao gerar uma senha temporária:

- revogar todas as sessões existentes;
- substituir a credencial;
- exigir login com a temporária;
- restringir o acesso à troca obrigatória.

## Expiração

Quando os 30 minutos terminarem:

- a senha temporária não pode mais ser usada;
- a senha anterior não é restaurada;
- um responsável autorizado precisa gerar outra temporária.
