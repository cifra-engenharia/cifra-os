# Envelope criptográfico de secrets separado das configurações

## Status

Aceito — execução do plano da ADM-026 / DAN-52 solicitada em 06/10/2026.

## Contexto

O catálogo de configurações comuns devolve e audita valores escalares. A DAN-52
exige AES-256-GCM com DEK aleatória, chave mestra fora do banco, integridade e
descriptografia interna autorizada, preparando evolução sem implementar KMS
nem rotação completa. A DAN-53 trata gestão administrativa e troca de valores.

## Decisão

- Persistir envelopes em tabela própria, com migration aditiva e RLS sem policies.
- Usar `node:crypto`, sem novas bibliotecas: DEK aleatória por criação,
  AES-256-GCM para conteúdo e proteção da DEK, com nonces independentes.
- Autenticar identidade, versões e finalidade no AAD dos dois estágios.
- Separar formato do envelope da versão da chave mestra e carregar chaves
  exclusivamente de configuração protegida do servidor, por provedor explícito.
- Autorizar leitores e escritores internos por consumidor e chave definidos
  no código, com negação por padrão e nenhuma rota de revelação.
- Auditar criação atomicamente com o contrato administrativo existente,
  protegendo integralmente os snapshots de secrets.

## Consequências

Leitura de envelopes antigos exige a chave externa da respectiva versão.
Trocar a versão ativa não reprotege registros anteriores. Backup das chaves
é necessário para recuperação; perda da chave não tem alternativa técnica.
Novos consumidores precisam de declaração explícita e autorização no fluxo
de origem. KMS, rotação completa e substituição de valores requerem suas issues.

Contrato, configuração e recuperação estão em
[Gestão de secrets](../modulos/admin/SECRETS.md).
