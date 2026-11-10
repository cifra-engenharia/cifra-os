# ADR-026 — Desenvolvimento local e promoção após aprovação

Status: aprovado pelo usuário em 09/10/2026.

## Contexto

As integrações usavam `test` no Supabase remoto. A validação manual da ADM028
utilizou um Supabase Docker separado com schema `public`, por meio de um runner
temporário. A DAN-74 evidenciou que esse preparo não era o fluxo normal do projeto.

## Decisão

Usar Supabase Docker com Auth local para desenvolvimento. Separar o schema `dev`
da aplicação no navegador do schema `test` das integrações. Manter `public` como
destino do ambiente compartilhado e da aplicação publicada. Validar hosts locais
e schemas no runtime e nos comandos locais, mantendo autorização real.

Conforme atualização do fluxo em 03/11/2026, primeiro se aprovam os testes
locais; somente depois se solicita autorização específica para produção.
Após ambas as aprovações, a finalização inclui as migrations autorizadas no
destino public e sua verificação. Nenhuma migration é aplicada automaticamente
no startup/build. Operações destrutivas e mudanças fora da issue não são cobertas
por essa autorização. Não promover dados nem credenciais de fixtures.

## Complemento aprovado em 10/11/2026

Consolidar valores reais de dev, test e prod em um único .env ignorado pelo Git,
com prefixos DEV_, TEST_ e PROD_. Seleção explícita por comando, sem fallback
remoto. npm run dev inicia Docker Desktop no Windows, aguarda os serviços e
inicia Next conectado ao Docker existente. Preservar volume, contas e chaves;
arquivar configurações anteriores fora da leitura automática. Não executar
migrations/seeds no startup. Produção permanece sujeita às aprovações anteriores.

## Consequências

Dev exige configuração local explícita. Integrações não acessam mais o Supabase
remoto. Auth e fixtures locais precisam ser preparados; seeds de domínio não criam
Admin. Os procedimentos estão centralizados em [Ambientes](../AMBIENTES.md).
Complementa a ADR-020, preservando `test` como schema exclusivo das integrações.
