# Endereços

## Consulta

Em **Endereços** (`/enderecos`), qualquer colaborador com acesso à área autenticada pode consultar as unidades ativas do país. A etapa de lotação já exigida pelo sistema continua valendo. A tela começa na UF da lotação quando há unidades ativas ali. Caso contrário abre em Todos.

Selecione um estado no mapa regional ou na lista. A lista inclui todas as UFs com unidades ativas, inclusive fora do recorte do mapa de Portais. No celular, toque no estado para abrir o seletor. Uma busca por unidade, cidade, rua ou CEP abrange todos os estados. Limpar a busca restaura a seleção. A preferência entre lista e cartões fica no navegador por usuário.

O nome abre os detalhes. Copiar monta o endereço completo. Ver mapa carrega o mapa incorporado sob demanda. Para links compartilhados que não contêm o mapa incorporado, a prévia pode usar o endereço postal. Use Abrir Maps para conferir o ponto cadastrado. A consulta geral omite rascunhos, inativos, histórico e vínculos.

## Gestão

Em **GTI → Gestão de endereços** (`/gti/enderecos`), a lista inicia em Ativos. Use os filtros de situação e UF e a busca. Para criar uma unidade, selecione Novo endereço e salve um rascunho com pelo menos o nome. O rascunho continua restrito ao GTI até a ativação explícita.

Confira CEP, logradouro, número (inclusive S/N), bairro, cidade, UF e link HTTPS do Google Maps antes de ativar. O complemento é opcional. O ViaCEP auxilia o preenchimento de campos vazios. Falhas de consulta permitem preenchimento manual. Confira o cartão e o destino no mapa antes de salvar. Alterações salvas em unidades ativas valem imediatamente. A inativação preserva vínculos e histórico.

### Exclusão definitiva

A lixeira na listagem permite excluir rascunhos, ativos e inativos. É preciso reunir as três permissões de gestão, conferir a unidade, marcar a confirmação e selecionar **Excluir**. Para suspender a consulta temporariamente, use **Inativar**.

O servidor revalida as permissões e a versão do cadastro. Remove a unidade e suas associações e registra o evento `EXCLUIR` na mesma transação. Clientes, contratos e auditoria permanecem. A carga local consulta o histórico de importação para não recriar registros excluídos.

A seção de Licitações aceita vários clientes e contratos de forma independente. Vincular um contrato não adiciona automaticamente seu cliente. A pesquisa retorna até 30 opções ativas por vez. Refine o termo para localizar outras. Vínculos antigos com cadastros inativos são identificados e podem ser removidos. A API de gestão disponibiliza apenas identificação e situação cadastral, sem valores, garantias ou acesso geral a Licitações.

## Operação local

A migration `0043_enderecos` cria as tabelas de unidades e associações, com proteção por linha. O catálogo inicial inclui três [perfis e permissões](../admin/CATALOGO_PERMISSOES.md). Atribua os perfis pelo GTI. A alteração de situação exige leitura e permissão específica. O servidor confere as permissões novamente na transação de escrita. Em caso de conflito de versão, recarregue e revise os dados antes de reaplicar suas alterações.

Após as migrations e o seed de desenvolvimento, execute `npx tsx prisma/importar-enderecos-dev.ts` somente para a carga inicial local. O script valida o banco local e o schema dev, lê `prisma/enderecos-intranet.json` e cria até 21 rascunhos sem vínculos. A origem única impede duplicação e preserva edições em reexecuções. A importação não é executada no seed de testes nem em produção.

Antes da ativação, confirmar todos os destinos, os bairros e CEPs de Mata Sul e Pajeú, o CEP de Região Sul e o número de União dos Palmares. A carga corrigiu a repetição de CEP em Ipojuca e separou Luzia de Aracaju no Galpão. Nenhum endereço foi publicado pela carga.
