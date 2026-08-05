import type { CategoriaCargo } from "@/generated/prisma/client";

export const CARGO_CATEGORY_LABELS: Record<CategoriaCargo, string> = {
  GERENCIA: "Gerência",
  DIRETORIA: "Diretoria",
  COORDENACAO: "Coordenação",
  SUPERVISAO: "Supervisão",
  ADMINISTRATIVO: "Administrativo",
  OPERACIONAL: "Operacional",
  OUTRO: "Outro",
};
