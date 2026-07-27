# Autorização por camada

## 1. Navegação

O menu é montado com base nas permissões.

Exemplos:

- contratos exigem `licitacoes.contratos.visualizar`;
- funcionários exigem `rh.funcionarios.visualizar`;
- Administração exige usuário Admin.

## 2. Rotas

A tentativa de abrir URL diretamente deve ser bloqueada.

## 3. Server Actions e Route Handlers

Validar:

- sessão;
- usuário ativo;
- tipo Admin ou permissão necessária;
- entrada;
- regra de negócio.

## 4. Services

A autorização também deve existir na fronteira de negócio.

Não confiar apenas no guard da rota.

## 5. Repository

Repository não decide permissão. Recebe uma operação já autorizada.

## 6. RLS

RLS é defesa adicional.

Nenhuma leitura direta está aprovada inicialmente.

## 7. Perfil inativo

Perfil inativo não concede permissões, mesmo se o vínculo em `usuarios_perfis` permanecer.

## 8. Usuário inativo

Usuário inativo perde acesso.

A invalidação exata da sessão ainda será definida.

## 9. Recuperação da conta Admin

A ação de redefinir a conta Admin aceita:

```text
usuário local ATIVO
+
perfil ativo
+
permissão admin.usuarios.redefinir_senha_admin
```

A permissão não libera navegação administrativa.

A rota ou ação específica deve ser acessível sem expor o restante do módulo.

Admin continua autorizado a redefinir usuários comuns pelo seu acesso excepcional.
