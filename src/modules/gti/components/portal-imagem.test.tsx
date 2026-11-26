import { fireEvent, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import { PortalImagem } from "./portal-imagem";

afterEach(() => vi.restoreAllMocks());

it("usa o ícone quando a imagem já falhou antes de o React receber o erro", () => {
  vi.spyOn(HTMLImageElement.prototype, "complete", "get").mockReturnValue(true);
  const { container } = render(
    <PortalImagem
      endereco="https://example.test/portal.png"
      tipo="PAINEIS_BI"
    />,
  );

  expect(container.querySelector("img")).toBeNull();
  expect(container.querySelector("svg.tabler-icon-chart-bar")).not.toBeNull();
});

it("usa o ícone quando a imagem falha depois de ser anexada", () => {
  const { container } = render(
    <PortalImagem
      endereco="https://example.test/portal.png"
      tipo="LINKS_FORMULARIOS"
    />,
  );
  const imagem = container.querySelector("img");
  expect(imagem).not.toBeNull();
  fireEvent.error(imagem!);

  expect(container.querySelector("img")).toBeNull();
  expect(
    container.querySelector("svg.tabler-icon-clipboard-list"),
  ).not.toBeNull();
});
