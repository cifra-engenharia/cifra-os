import { beforeEach, expect, it, vi } from "vitest";
import { GET } from "@/app/api/gti/portais/[id]/historico/route";
import { AuthorizationError } from "@/modules/auth/authorization/authorization.errors";

const { autorizar, consultar } = vi.hoisted(() => ({
  autorizar: vi.fn(),
  consultar: vi.fn(),
}));
vi.mock("@/modules/auth/authorization/authorization.server", () => ({
  requirePermission: autorizar,
}));
vi.mock("@/core/database/prisma", () => ({ prisma: {} }));
vi.mock("./portal-historico.repository", () => ({
  PortalHistoricoRepository: class {
    consultar = consultar;
  },
}));

const id = "d48f34f1-27b9-4441-80eb-84c4a000aa9b";
function chamar(query = "", portalId = id) {
  return GET(
    new Request(
      "http://localhost/api/gti/portais/" + portalId + "/historico" + query,
    ),
    {
      params: Promise.resolve({ id: portalId }),
    },
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  autorizar.mockResolvedValue({ usuarioId: id });
});

it.each([
  ["AUTHENTICATION_REQUIRED", 401],
  ["ACCESS_DENIED", 403],
] as const)(
  "recusa %s antes de consultar o histórico",
  async (codigo, status) => {
    autorizar.mockRejectedValue(new AuthorizationError(codigo));
    const resposta = await chamar("?pagina=2");
    expect(resposta.status).toBe(status);
    expect(autorizar).toHaveBeenCalledWith("portais.administracao.visualizar");
    expect(consultar).not.toHaveBeenCalled();
  },
);

it("devolve o histórico paginado como resposta privada", async () => {
  const pagina = {
    portal: { id, nome: "Chamados" },
    pagina: 2,
    paginas: 2,
    total: 21,
    eventos: [],
  };
  consultar.mockResolvedValue(pagina);
  const resposta = await chamar("?pagina=2");
  expect(resposta.status).toBe(200);
  expect(resposta.headers.get("cache-control")).toBe("private, no-store");
  expect(await resposta.json()).toEqual(pagina);
  expect(consultar).toHaveBeenCalledWith(id, 2);
});

it("recusa ID malformado e responde 404 para portal inexistente", async () => {
  expect((await chamar("", "invalido")).status).toBe(400);
  expect(consultar).not.toHaveBeenCalled();
  consultar.mockResolvedValue(null);
  expect((await chamar("?pagina=2&pagina=3")).status).toBe(404);
  expect(consultar).toHaveBeenCalledWith(id, 1);
});
