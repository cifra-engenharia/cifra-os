# Módulo RH/DP

Responsabilidades:

- cargos;
- setores e associação opcional ao vínculo empregatício;
- funcionários;
- importação;
- exportação;
- auditoria de RH.

RH não administra usuários do ERP.

## Estado atual

O cadastro de Cargos está implementado em `/rh-dp/cargos`, com consulta,
paginação, criação, edição, inativação e reativação. Consulte
`docs/modulos/rh/CARGOS.md` para as regras, permissões e limitações atuais.

A modelagem de funcionários, vínculos empregatícios e movimentações foi concluída
e o módulo está implementado em `/rh-dp/funcionarios`, com cadastro, consulta,
edição, desligamento, readmissão, lotação e histórico. Consulte
`docs/modulos/rh/FUNCIONARIOS.md`. Importação CSV e exportação continuam
pendentes.
