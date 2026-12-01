# Implantação de Portais básicos

O autocadastro pode conceder **Portais básicos** depois de confirmar o e-mail
corporativo. A conta abre o catálogo e tem **Portais** como único item da
barra lateral enquanto esse for seu único perfil ativo e estiver sem permissões
de módulos do ERP.

## Catálogo aprovado

Em cada portal, selecione **Operacional** em **Alagoas**, **Sergipe** e
**Pernambuco**. Confira descrição curta, nome e endereço de cada item antes
de ativá-lo. Use os cadastros da intranet atual como fonte dos recursos.
Cadastre um responsável quando houver contato confirmado. [Portais na intranet atual](https://intranet-cifra.netlify.app/portal/portals)

| Portal | Recursos no catálogo validado |
| --- | --- |
| AHGORA - Ponto Digital 🚏 | Registrar ponto e Acompanhar ponto |
| Base SIGA | Base |
| Bolão da Cifra | Bolão |
| Comunicação Interna 📢 | Portal de Notícias |
| REQUISIÇÕES INTERNAS - ClickUp | ClickUp |
| Servidor de Arquivos 📂 | Servidor de Arquivos |
| Universidade Cifra | Playlist do Youtube, Guia prático dos ativos da Cifra, Apresentação Urmobo e S.I.G.A. |
| 📃 Repositório de Arquivos e Modelo de Documentos | Repositório e Termos dos Aparelhos |

O tutorial de ClickUp da **Universidade Cifra** precisa de revisão do link de
compartilhamento antes de ser incluído. Confirme que cada serviço externo
permite o acesso ao público pretendido por meio das permissões do próprio
serviço.

## Ordem de aplicação

1. Após a aprovação dos testes locais e a autorização específica de produção,
   confirme o destino `public` e revise a migration
   `0034_cadastro_por_email`. Ela permite autocadastro sem funcionário
   vinculado e substitui a restrição `ck_usuarios_tipo_funcionario` mantendo
   a regra de que Admin não possui vínculo. A remoção da restrição anterior
   exige confirmação específica antes da aplicação.
2. Antes da primeira publicação, confira o SMTP, a **Site URL** e as
   **Redirect URLs** no Supabase de produção. Coordene a troca do template
   **Confirm signup** com a publicação, conforme [Cadastro e login](../../autenticacao/CADASTRO_E_LOGIN.md).
   O template deve preservar o parâmetro `cadastro` recebido em `.RedirectTo`
   para que os novos links concluam o autocadastro. Depois de aplicar a
   migration autorizada, publique o código no projeto **cifra-os**, ambiente
   **Production** da Vercel. Mantenha `AUTH_CADASTRO_PORTAIS_BASICOS` ausente
   ou com valor `false` durante o provisionamento.
3. Em **GTI → Perfis e Permissões**, localize ou crie **Portais básicos**.
   Confirme que está ativo e sem permissões de módulos.
4. Em **GTI → Gestão de portais**, localize os cadastros equivalentes ou crie
   os que estiverem faltando. Preserve os vínculos e locais já aprovados
   para outros perfis. Confira os três locais operacionais de cada portal e
   publique os cadastros. Use o fluxo da aplicação e os registros da intranet
   atual para preencher os campos. Os dados manuais de `dev` ficam no banco local.
5. Abra **Portais** na linha do perfil **Portais básicos** e confira se os
   oito cadastros da tabela estão ativos e vinculados. Revise qualquer vínculo
   extra antes de habilitar a concessão. Registre a conferência do perfil,
   dos locais e do histórico do GTI.
6. Configure `AUTH_CADASTRO_PORTAIS_BASICOS=true` na Vercel em **Production**
   e aplique a configuração na implantação autorizada.

As contas confirmadas durante o provisionamento ficam em `AGUARDANDO_ACESSO`.
A concessão automática vale para novos usuários criados a partir da habilitação.
Para quem já ficou aguardando, atribua o perfil individualmente pelo GTI.

O provisionamento do catálogo usa o fluxo do GTI. A migration da entrega
trata o cadastro por e-mail. As aprovações seguem [Ambientes](../../AMBIENTES.md).

## Desligar a concessão automática

Defina `AUTH_CADASTRO_PORTAIS_BASICOS=false` e aplique a configuração em uma
implantação autorizada. Novos cadastros passam a aguardar perfil. Os vínculos
já concedidos são administrados no GTI.
