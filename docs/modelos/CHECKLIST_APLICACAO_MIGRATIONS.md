# Checklist para aplicar migrations

## Antes

- [ ] confirmar que a URL aponta para desenvolvimento;
- [ ] confirmar o schema `public`;
- [ ] criar backup;
- [ ] configurar shadow database separado;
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
- [ ] remover o ambiente descartável.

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
