import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import {
  AccessContextContent,
  AccessContextProvider,
} from "./incorporacao.client";

const navigation = vi.hoisted(() => ({ path: "/portais", query: "" }));
vi.mock("next/navigation", () => ({
  usePathname: () => navigation.path,
  useSearchParams: () => new URLSearchParams(navigation.query),
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  navigation.path = "/portais";
  navigation.query = "";
});

it("mantém o aviso visível e confere a conta antes de exibir o conteúdo de outra rota", async () => {
  const revision = crypto.randomUUID();
  let allowResponse!: (response: Response) => void;
  const request = vi.fn(
    () =>
      new Promise<Response>((resolve) => {
        allowResponse = resolve;
      }),
  );
  vi.stubGlobal("fetch", request);

  const view = (label: string) => (
    <AccessContextProvider revision={revision}>
      <p>Incorporando o usuário</p>
      <AccessContextContent>
        <p>{label}</p>
      </AccessContextContent>
    </AccessContextProvider>
  );
  const { rerender } = render(view("Catálogo"));
  expect(screen.getByText("Catálogo")).toBeVisible();
  expect(request).not.toHaveBeenCalled();

  navigation.path = "/portais/pernambuco";
  rerender(view("Detalhes do estado"));
  expect(screen.getByText("Incorporando o usuário")).toBeVisible();
  const status = screen.getByRole("status");
  expect(status).toHaveTextContent("Conferindo a conta em uso…");
  expect(screen.getByText("Conferindo a conta em uso…")).toHaveClass("sr-only");
  expect(status.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
  expect(screen.queryByText("Detalhes do estado")).not.toBeInTheDocument();
  expect(request).toHaveBeenCalledWith("/api/incorporacao", {
    cache: "no-store",
  });

  await act(async () => allowResponse(Response.json({ revision })));
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
  expect(screen.getByText("Detalhes do estado")).toBeVisible();
});

it("revalida a rota anterior ao voltar antes da confirmação", async () => {
  const revision = crypto.randomUUID();
  const responses: Array<(response: Response) => void> = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          responses.push(resolve);
        }),
    ),
  );

  const view = (label: string) => (
    <AccessContextProvider revision={revision}>
      <AccessContextContent>
        <p>{label}</p>
      </AccessContextContent>
    </AccessContextProvider>
  );
  const { rerender } = render(view("Catálogo"));
  navigation.path = "/portais/pernambuco";
  rerender(view("Pernambuco"));
  navigation.path = "/portais";
  rerender(view("Catálogo após voltar"));

  expect(responses).toHaveLength(2);
  await act(async () => responses[0](Response.json({ revision })));
  expect(screen.queryByText("Catálogo após voltar")).not.toBeInTheDocument();
  await act(async () => responses[1](Response.json({ revision })));
  expect(screen.getByText("Catálogo após voltar")).toBeVisible();
});
