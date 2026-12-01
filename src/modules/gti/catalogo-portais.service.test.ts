import { expect, it, vi } from "vitest";
import { consultarEstadoCatalogo } from "./catalogo-portais.service";
import { requireLotacao } from "@/modules/auth/lotacao/lotacao.server";

vi.mock("server-only", () => ({}));
vi.mock("@/core/database/prisma", () => ({ prisma: {} }));
vi.mock("@/modules/auth/lotacao/lotacao.server", () => ({
  requireLotacao: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  notFound: () => { throw new Error("NOT_FOUND"); },
}));

it("só abre o mapa do estado de lotação de uma conta regular", async () => {
  vi.mocked(requireLotacao).mockResolvedValue({
    ufLotacao: "AL",
    access: { status: "AUTORIZADO", tipoUsuario: "REGULAR", usuarioId: "regular", identificacao: "Regular" },
  });
  await expect(consultarEstadoCatalogo("alagoas")).resolves.toMatchObject({ uf: "AL" });
  await expect(consultarEstadoCatalogo("piaui")).rejects.toThrow("NOT_FOUND");
});

it("inclui Piauí na consulta do Admin", async () => {
  vi.mocked(requireLotacao).mockResolvedValue({
    ufLotacao: null,
    access: { status: "AUTORIZADO", tipoUsuario: "ADMIN", usuarioId: "admin", identificacao: "Administrador" },
  });
  await expect(consultarEstadoCatalogo("piaui")).resolves.toMatchObject({ uf: "PI" });
});
