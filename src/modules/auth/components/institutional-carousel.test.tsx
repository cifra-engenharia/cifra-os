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
  vi.unstubAllGlobals();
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
  expect(screen.getByRole("heading")).toHaveTextContent("Cifra em vídeo");
});

it("respeita movimento reduzido e permite navegar sem carregar vídeo", () => {
  mount(true);
  act(() => {
    vi.advanceTimersByTime(5000);
  });
  expect(screen.getByRole("heading")).toHaveTextContent("Onde atuamos");
  fireEvent.click(screen.getByRole("button", { name: "Slide anterior" }));
  expect(screen.getByRole("heading")).toHaveTextContent("Cifra em vídeo");
  expect(document.querySelector("video, iframe")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Próximo slide" }));
  expect(screen.getByRole("heading")).toHaveTextContent("Onde atuamos");
});
