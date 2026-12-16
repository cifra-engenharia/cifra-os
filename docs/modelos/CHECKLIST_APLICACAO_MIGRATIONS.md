# Checklist para aplicar migrations

Procedimento vigente: [Ambientes](../AMBIENTES.md) e [Docker local](../DOCKER_LOCAL.md).

## Preparação e validação local

- [ ] Revisar SQL, dependências, compatibilidade do código e preservação dos dados.
- [ ] Confirmar host local e permissões efetivas; usar `dev` para validação manual e `test` para integrações.
- [ ] Usar dependências instaladas; mudanças de dependências exigem autorização própria.
- [ ] Validar schema e gerar client com a configuração local correspondente.
- [ ] Configurar shadow database separado quando a geração exigir; `migrate deploy` não o utiliza.
- [ ] Aplicar migrations revisadas com `npm run db:dev:migrate` e `npm run db:test:migrate`.
- [ ] Executar seeds locais pertinentes e testes de constraints, transações e regras afetadas.
- [ ] Limpar somente fixtures da suíte; preservar os dados manuais de dev.
- [ ] Apresentar resultados e aguardar aprovação explícita dos testes locais.

## Aplicação no public compartilhado/produção

- [ ] Depois da aprovação dos testes, obter autorização específica, identificando destino, alterações e migrations.
- [ ] Confirmar host, banco, schema `public` e permissões efetivas sem expor credenciais.
- [ ] Conferir todas as migrations pendentes com `npm run db:public:status`; não executar se alguma estiver fora do escopo autorizado.
- [ ] Conferir o procedimento de recuperação e a comunicação. Backup é opcional e dispensa confirmação. Operações críticas ou potencialmente irreversíveis são executadas pelo responsável humano.
- [ ] Coordenar aplicação e deploy conforme compatibilidade; merge/deploy exigem autorização própria.
- [ ] Usar `npm run db:public:deploy -- --approved` após a autorização específica na conversa, sem identificador de entrega.
- [ ] Conferir status, estruturas e preservação dos dados. Registrar na conversa o destino, as migrations aplicadas e o resultado por ambiente, sem expor credenciais.
- [ ] Executar seed de produto somente se revisado e autorizado; nunca copiar fixtures ou credenciais locais.

O argumento declara a aprovação; não a verifica automaticamente. O comando
aplica todas as migrations pendentes. O Linear não é necessário.

## Nunca

- Usar `db push` como substituto de migration.
- Executar testes automatizados em produção ou substituir validação local por produção.
- Usar o banco da aplicação como shadow database.
- Tratar aprovação do plano, implementação ou testes como autorização de produção.
- Recriar o bootstrap encerrado do Admin de produção.
