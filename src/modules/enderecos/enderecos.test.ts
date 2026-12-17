import { it, expect } from "vitest";
import { gtiNavigationItems } from "../gti/navigation";
import {
  dadosSchema,
  publicar,
  filtrar,
  formatar,
  permissoes,
  transicao,
  linkMaps,
} from "./service";
const dados = {
  nome: "Guabiraba",
  cep: "52490005",
  logradouro: "Estr. da Mumbeca",
  numero: "305 F",
  bairro: "Guabiraba",
  cidade: "Paulista",
  uf: "PE",
  complemento: "",
  mapa: "https://maps.app.goo.gl/Exemplo",
  clientes: [],
  contratos: [],
};
it("abre gestão somente com leitura específica", () => {
  expect(
    gtiNavigationItems((p) => p === "enderecos.administracao.visualizar"),
  ).toContainEqual({ href: "/gti/enderecos", label: "Gestão de endereços" });
  expect(
    gtiNavigationItems((p) => p.startsWith("portais.")).some(
      (x) => x.href === "/gti/enderecos",
    ),
  ).toBe(false);
});
it("exige permissões separadas para gravar e publicar", () => {
  expect(permissoes("salvar")).toEqual([
    "enderecos.administracao.visualizar",
    "enderecos.administracao.gerenciar",
  ]);
  expect(permissoes("ativar")).toEqual([
    "enderecos.administracao.visualizar",
    "enderecos.administracao.alterar_status",
  ]);
  expect(() => transicao("RASCUNHO", "inativar")).toThrow();
  expect(transicao("INATIVO", "ativar")).toBe("ATIVO");
});
it("aceita rascunho com nome e publicação sem vínculos", () => {
  expect(dadosSchema.parse({ ...dados, cep: "", uf: "", mapa: "" }).nome).toBe(
    "Guabiraba",
  );
  expect(() => publicar({ ...dados, cep: "" })).toThrow();
  expect(() => publicar({ ...dados, numero: "S/N" })).not.toThrow();
  expect(() => publicar({ ...dados, mapa: "" })).toThrow();
  expect(dadosSchema.safeParse({ ...dados, nome: " " }).success).toBe(false);
});
it("não publica uma URL sem destino", () => {
  expect(linkMaps("https://www.google.com/maps")).toBe(false);
  expect(linkMaps("https://www.google.com/maps/embed")).toBe(false);
});
it("rejeita destinos externos e aceita formatos do Maps", () => {
  for (const link of [
    "javascript:alert(1)",
    "https://google.com.fake/maps",
    "https://www.google.com/url?url=other",
    "https://maps.app.goo.gl/",
    "https://evil@www.google.com/maps/x",
  ])
    expect(linkMaps(link)).toBe(false);
  expect(linkMaps("https://www.google.com/maps/place/Paulista")).toBe(true);
});
it("busca nacional e formatação sem campos vazios", () => {
  const al = { ...dados, nome: "Maceió", uf: "AL" };
  expect(filtrar([dados, al], "PE", "maceio")).toEqual([al]);
  expect(filtrar([dados, al], "PE", "")).toEqual([dados]);
  expect(filtrar([dados], "AL", "52490-005")).toHaveLength(1);
  expect(formatar(dados)).toBe(
    "Estr. da Mumbeca, 305 F - Guabiraba, Paulista - PE, CEP 52490-005.",
  );
});
