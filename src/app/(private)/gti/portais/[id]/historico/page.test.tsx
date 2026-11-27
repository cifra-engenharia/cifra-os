import { beforeEach, expect, it, vi } from "vitest";
import { AuthorizationError } from "@/modules/auth/authorization/authorization.errors";
import HistoricoDoPortal from "./page";

const mocks = vi.hoisted(() => ({
  requirePermission: vi.fn(),
  consultar: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error("NOT_FOUND");
  }),
}));
vi.mock("@/core/database/prisma", () => ({ prisma: {} }));
vi.mock("@/modules/auth/authorization/authorization.server", () => ({
  requirePermission: mocks.requirePermission,
}));
vi.mock("@/modules/gti/portal-historico.repository", () => ({
  PortalHistoricoRepository: class {
    consultar = mocks.consultar;
  },
}));
vi.mock("next/navigation", () => ({ notFound: mocks.notFound }));

const id = "d48f34f1-27b9-4441-80eb-84c4a000aa9b";
const abrir = (portalId = id) =>
  HistoricoDoPortal({
    params: Promise.resolve({ id: portalId }),
    searchParams: Promise.resolve({ pagina: "2" }),
  });

beforeEach(() => {
  vi.resetAllMocks();
  mocks.requirePermission.mockResolvedValue({});
});

it("exige a permissão de visualizar antes de ler eventos", async () => {
  mocks.requirePermission.mockRejectedValue(
    new AuthorizationError("ACCESS_DENIED"),
  );
  await expect(abrir()).rejects.toThrow("NOT_FOUND");
  expect(mocks.requirePermission).toHaveBeenCalledWith(
    "portais.administracao.visualizar",
  );
  expect(mocks.consultar).not.toHaveBeenCalled();
});

it("não consulta IDs inválidos e retorna não encontrado para portal ausente", async () => {
  await expect(abrir("invalido")).rejects.toThrow("NOT_FOUND");
  expect(mocks.consultar).not.toHaveBeenCalled();
  mocks.consultar.mockResolvedValue(null);
  await expect(abrir()).rejects.toThrow("NOT_FOUND");
  expect(mocks.consultar).toHaveBeenCalledWith(id, 2);
});
