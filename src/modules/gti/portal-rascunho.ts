import { z } from "zod";
import { ufsLotacao } from "@/core/lotacao/estados";

function opcional(schema: z.ZodString) {
  return schema.nullish().transform((value) => value || null);
}

const responsavel = z.preprocess(
  (value) => (value === "" ? null : value),
  z.uuid().nullish(),
);
const item = z.strictObject({
  id: z.uuid().optional(),
  nome: z.string().trim().min(1).max(100),
  urlAcesso: z.string().trim().min(1),
  descricao: opcional(z.string().trim().max(300)),
  urlBase: opcional(z.string().trim()),
  horario: opcional(z.string().trim().max(200)),
  responsavelId: responsavel,
});
const local = z.strictObject({
  uf: z.enum(ufsLotacao),
  area: z.enum(["OPERACIONAL", "COMERCIAL"]),
});

export const portalRascunhoSchema = z
  .strictObject({
    nome: z.string().trim().min(3).max(100),
    tipo: z.enum(["LINKS_FORMULARIOS", "PAINEIS_BI"]),
    imagem: opcional(z.string().trim()),
    descricaoCurta: opcional(z.string().trim().max(200)),
    descricaoCompleta: opcional(z.string().trim().max(3000)),
    responsavelId: responsavel,
    responsavelEmail: z.string().trim().max(254).pipe(z.email()).nullish(),
    itens: z.array(item).default([]),
    locais: z.array(local).default([]),
  })
  .superRefine((portal, ctx) => {
    if (portal.responsavelId && portal.responsavelEmail) {
      ctx.addIssue({
        code: "custom",
        path: ["responsavelEmail"],
        message: "Escolha um usuário ou informe um e-mail avulso.",
      });
    }
    const nomes = new Set<string>();
    const ids = new Set<string>();
    portal.itens.forEach((item, index) => {
      const nome = item.nome.toLowerCase();
      if (nomes.has(nome))
        ctx.addIssue({
          code: "custom",
          path: ["itens", index, "nome"],
          message: "Nome de item repetido.",
        });
      nomes.add(nome);
      if (item.id) {
        if (ids.has(item.id))
          ctx.addIssue({
            code: "custom",
            path: ["itens", index, "id"],
            message: "Item repetido.",
          });
        ids.add(item.id);
      }
      if (portal.tipo === "LINKS_FORMULARIOS") {
        for (const campo of ["urlBase", "horario"] as const) {
          if (item[campo])
            ctx.addIssue({
              code: "custom",
              path: ["itens", index, campo],
              message: "Limpe este campo exclusivo de BI.",
            });
        }
      }
    });
    const locais = new Set<string>();
    portal.locais.forEach(({ uf, area }, index) => {
      const chave = uf + "/" + area;
      if (locais.has(chave))
        ctx.addIssue({
          code: "custom",
          path: ["locais", index],
          message: "Local repetido.",
        });
      locais.add(chave);
    });
  });
