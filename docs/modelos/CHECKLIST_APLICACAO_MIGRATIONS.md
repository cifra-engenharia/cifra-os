# Checklist para aplicar migrations

## Antes

- [ ] seguir `../AMBIENTES.md`: validar em dev/test locais antes de public;
- [ ] para public, confirmar aprovação humana da issue e de todas as migrations pendentes;

- [ ] confirmar que a URL aponta para desenvolvimento;
- [ ] confirmar o schema `public`;
- [ ] criar backup;
- [ ] configurar shadow database separado quando exigido pelo comando de geração (`migrate deploy` não o utiliza);
- [ ] revisar `.env`;
- [ ] instalar dependências;
- [ ] executar `prisma validate`;
- [ ] executar `prisma generate`;
- [ ] revisar SQL das migrations;
- [ ] comunicar os demais desenvolvedores.

## Validação descartável

- [ ] aplicar em banco/schema descartável;
- [ ] executar seed;
- [ ] testar constraints;
- [ ] testar único Admin ativo;
- [ ] testar código de contrato;
- [ ] testar CPF;
- [ ] testar redefinição ativa;
- [ ] testar faixas de vigência;
- [ ] limpar somente fixtures da suíte; preservar dados da validação manual em dev.

## Desenvolvimento compartilhado

- [ ] executar `prisma migrate status`;
- [ ] aplicar com `prisma migrate deploy`;
- [ ] executar seed explicitamente;
- [ ] gerar client;
- [ ] registrar a aplicação.

## Nunca

- [ ] usar `db push`;
- [ ] reutilizar a URL de desenvolvimento como shadow;
- [ ] aplicar primeiro em produção;
- [ ] seedar senha ou conta Admin no repositório.
