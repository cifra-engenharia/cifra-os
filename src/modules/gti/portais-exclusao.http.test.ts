import { beforeEach, expect, it, vi } from "vitest";
import * as rota from "@/app/api/gti/portais/[id]/route";
import { AuthorizationError } from "@/modules/auth/authorization/authorization.errors";
import {
  alterarStatus,
  gerenciar,
  PortalError,
  visualizar,
} from "./portais.service";

const { requireAllPermissions, excluir } = vi.hoisted(() => ({
  requireAllPermissions: vi.fn(),
  excluir: vi.fn(),
}));
vi.mock("@/modules/auth/authorization/authorization.server", () => ({
  requireAllPermissions,
  requireAnyPermission: vi.fn(),
  requirePermission: vi.fn(),
}));
vi.mock("@/core/database/prisma", () => ({ prisma: {} }));
vi.mock("./portais.repository", () => ({
  PortalRepository: class {
    excluir = excluir;
  },
}));

const id = "0247f18b-2744-48c8-a5b6-acfee95cd390";
const executor = "9247f18b-2744-48c8-a5b6-acfee95cd390";
const versoes = { versao: 1, versaoAcessos: 0 };
function remover(dados: unknown, portalId = id) {
  return rota.DELETE(
    new Request("http://localhost/api/gti/portais/" + portalId, {
      method: "DELETE",
      body: JSON.stringify(dados),
    }),
    { params: Promise.resolve({ id: portalId }) },
  );
}

beforeEach(() => vi.resetAllMocks());

it.each([
  ["AUTHENTICATION_REQUIRED", 401],
  ["ACCESS_DENIED", 403],
] as const)("recusa exclusão sem autorização (%s)", async (codigo, status) => {
  requireAllPermissions.mockRejectedValue(new AuthorizationError(codigo));
  expect((await remover(versoes)).status).toBe(status);
  expect(requireAllPermissions).toHaveBeenCalledWith([
    visualizar,
    gerenciar,
    alterarStatus,
  ]);
  expect(excluir).not.toHaveBeenCalled();
});

it("rejeita identificador inválido, revisões inválidas e campos adicionais", async () => {
  requireAllPermissions.mockResolvedValue({ usuarioId: executor });
  expect((await remover(versoes, "inválido")).status).toBe(400);
  expect((await remover({ versao: 1 })).status).toBe(400);
  expect((await remover({ ...versoes, versaoAcessos: -1 })).status).toBe(400);
  expect((await remover({ ...versoes, executor: id })).status).toBe(400);
  expect(excluir).not.toHaveBeenCalled();
});

it("usa o executor da sessão, devolve conflito e retorna o identificador após sucesso", async () => {
  requireAllPermissions.mockResolvedValue({ usuarioId: executor });
  excluir
    .mockRejectedValueOnce(new PortalError("A lista mudou.", 409))
    .mockResolvedValueOnce({ id });
  const conflito = await remover(versoes);
  expect(conflito.status).toBe(409);
  expect(excluir).toHaveBeenCalledWith(
    id,
    versoes,
    executor,
    conflito.headers.get("x-correlation-id"),
  );
  const resposta = await remover(versoes);
  expect(resposta.status).toBe(200);
  expect(await resposta.json()).toEqual({ id });
});
