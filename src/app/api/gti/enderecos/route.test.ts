import { beforeEach, expect, it, vi } from "vitest";
import { AuthorizationError } from "@/modules/auth/authorization/authorization.errors";
import { GET, POST } from "./route";
const mocks = vi.hoisted(() => ({
  autorizar: vi.fn(),
  gravar: vi.fn(),
  buscar: vi.fn(),
  cep: vi.fn(),
}));
vi.mock("@/modules/auth/authorization/authorization.server", () => ({
  requireAllPermissions: mocks.autorizar,
}));
vi.mock("@/modules/enderecos/runtime", () => ({
  repo: { gravar: mocks.gravar, buscar: mocks.buscar },
}));
vi.mock("@/modules/rh/funcionarios/viacep.gateway", () => ({
  ViaCepGateway: class {
    findAddress = mocks.cep;
  },
  ViaCepUnavailableError: class extends Error {},
}));
const url = "http://localhost/api/gti/enderecos";
const enviar = (dados: unknown) =>
  POST(new Request(url, { method: "POST", body: JSON.stringify(dados) }));
beforeEach(() => {
  vi.resetAllMocks();
  mocks.autorizar.mockRejectedValue(new AuthorizationError("ACCESS_DENIED"));
});
it.each(["cep", "clientes", "contratos"])(
  "impede consulta direta sem edição para %s",
  async (tipo) => {
    const r = await GET(new Request(url + "?tipo=" + tipo + "&q=52490005"));
    expect(r.status).toBe(403);
    expect(mocks.autorizar).toHaveBeenCalledWith([
      "enderecos.administracao.visualizar",
      "enderecos.administracao.gerenciar",
    ]);
    expect(mocks.cep).not.toHaveBeenCalled();
    expect(mocks.buscar).not.toHaveBeenCalled();
  },
);
it("autoriza a mudança de situação separadamente", async () => {
  expect(
    (await enviar({ acao: "ativar", id: crypto.randomUUID(), versao: 1 }))
      .status,
  ).toBe(403);
  expect(mocks.autorizar).toHaveBeenCalledWith([
    "enderecos.administracao.visualizar",
    "enderecos.administracao.alterar_status",
  ]);
  expect(mocks.gravar).not.toHaveBeenCalled();
});
it("exige as três permissões e confirmação para excluir", async () => {
  const pedido = { acao: "excluir", id: crypto.randomUUID(), versao: 1 };
  expect((await enviar({ ...pedido, confirmado: true })).status).toBe(403);
  expect(mocks.autorizar).toHaveBeenCalledWith([
    "enderecos.administracao.visualizar",
    "enderecos.administracao.gerenciar",
    "enderecos.administracao.alterar_status",
  ]);
  mocks.autorizar.mockResolvedValue({ usuarioId: "teste" });
  expect((await enviar(pedido)).status).toBe(400);
  expect(mocks.gravar).not.toHaveBeenCalled();
});
it("não aceita injetar situação ao salvar", async () => {
  mocks.autorizar.mockResolvedValue({ usuarioId: "teste" });
  const dados = {
    nome: "Base",
    cep: "",
    logradouro: "",
    numero: "",
    bairro: "",
    complemento: "",
    cidade: "",
    uf: "",
    mapa: "",
    clientes: [],
    contratos: [],
    situacao: "ATIVO",
  };
  expect((await enviar({ acao: "salvar", dados })).status).toBe(400);
  expect(mocks.gravar).not.toHaveBeenCalled();
});
