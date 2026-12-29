import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { InstitutionalCarousel } from "./institutional-carousel";

function mount(reduced = false) {
  vi.useFakeTimers();
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
  vi.stubGlobal("matchMedia", () => ({
    matches: reduced,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  render(<InstitutionalCarousel />);
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("exibe as 29 marcas dos clientes com nomes acessíveis e arquivos locais", () => {
  mount();
  fireEvent.click(screen.getByRole("button", { name: "Nossos clientes" }));
  const logos = screen.getAllByRole("img");
  expect(new Set(logos.map((logo) => logo.getAttribute("alt"))).size).toBe(29);
  expect(logos).toHaveLength(29);
  for (const logo of logos) {
    expect(logo).toHaveAccessibleName();
    expect(logo).toHaveAttribute(
      "src",
      expect.stringMatching(/^\/images\/clientes\//),
    );
  }
});

it("mantém as ilustrações da equipe sem carregar retratos", () => {
  mount();
  fireEvent.click(screen.getByRole("button", { name: "Quem faz a Cifra" }));
  expect(screen.getByText("Em breve, conheça a nossa equipe.")).toBeVisible();
  expect(document.querySelectorAll("svg[viewBox='0 0 100 100']")).toHaveLength(12);
  expect(document.querySelector("img")).toBeNull();
});

it("avança sozinho, pausa com o foco e permite retomar", () => {
  mount();
  const advance = (ms = 5000) =>
    act(() => {
      vi.advanceTimersByTime(ms);
    });
  advance();
  expect(screen.getByRole("heading")).toHaveTextContent("Nossos clientes");
  advance(3000);
  fireEvent.focus(screen.getByRole("button", { name: "Próximo slide" }));
  advance();
  expect(screen.getByRole("heading")).toHaveTextContent("Nossos clientes");
  fireEvent.click(screen.getByRole("button", { name: "Iniciar rotação" }));
  advance(1999);
  expect(screen.getByRole("heading")).toHaveTextContent("Nossos clientes");
  advance(1);
  expect(screen.getByRole("heading")).toHaveTextContent("Quem faz a Cifra");
  advance(4999);
  expect(screen.getByRole("heading")).toHaveTextContent("Quem faz a Cifra");
  advance(1);
  expect(screen.getByRole("heading")).toHaveTextContent("@cifraengenharia");
  expect(screen.queryByText("Cifra em vídeo")).toBeNull();
  const video = document.querySelector("video");
  expect(video?.muted).toBe(true);
  expect(video?.play).toHaveBeenCalled();
  advance(5000);
  fireEvent.click(screen.getByRole("button", { name: "Pausar rotação" }));
  expect(video?.pause).toHaveBeenCalled();
  advance(10000);
  fireEvent.click(screen.getByRole("button", { name: "Iniciar rotação" }));
  advance(4999);
  expect(video).toBeInTheDocument();
  advance(1);
  expect(screen.getByRole("heading")).toHaveTextContent("Onde atuamos");
  expect(video).not.toBeInTheDocument();
});

it("inicia o vídeo ao entrar pelas setas ou pelo indicador", () => {
  mount();
  const click = (name: string) =>
    fireEvent.click(screen.getByRole("button", { name }));
  click("Slide anterior");
  expect(HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(1);
  click("Slide anterior");
  click("Próximo slide");
  expect(HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(2);
  click("Próximo slide");
  click("Vídeos da Cifra");
  expect(HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(3);
  act(() => {
    vi.advanceTimersByTime(10000);
  });
  expect(screen.getByRole("heading")).toHaveTextContent("Onde atuamos");
});

it("respeita movimento reduzido e só monta o vídeo no quarto slide", () => {
  mount(true);
  act(() => {
    vi.advanceTimersByTime(5000);
  });
  expect(screen.getByRole("heading")).toHaveTextContent("Onde atuamos");
  expect(document.querySelector("video")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Slide anterior" }));
  expect(screen.getByRole("heading")).toHaveTextContent("@cifraengenharia");
  expect(document.querySelector("video")?.play).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Próximo slide" }));
  expect(screen.getByRole("heading")).toHaveTextContent("Onde atuamos");
});
