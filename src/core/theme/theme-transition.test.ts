import { afterEach, describe, expect, it, vi } from "vitest";

import { cancelThemeTransition, transitionTheme } from "./theme-transition";

function mockTransition() {
  let update!: () => void;
  const ready = Promise.withResolvers<void>();
  const finished = Promise.withResolvers<void>();
  const transition = {
    ready: ready.promise,
    finished: finished.promise,
    skipTransition: vi.fn(),
  };
  const start = vi.fn((callback: () => void) => {
    update = callback;
    return transition;
  });
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({ matches: false })),
  );
  Object.defineProperty(document, "startViewTransition", {
    configurable: true,
    value: start,
  });
  return { update: () => update(), ready, finished, transition, start };
}

afterEach(() => {
  cancelThemeTransition();
  delete (document as Partial<Document>).startViewTransition;
  vi.unstubAllGlobals();
});

describe("theme transition", () => {
  it("aplica imediatamente sem suporte", () => {
    const apply = vi.fn();
    transitionTheme(apply);
    expect(apply).toHaveBeenCalledOnce();
  });

  it("respeita movimento reduzido", () => {
    const mock = mockTransition();
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => ({ matches: true })),
    );
    const apply = vi.fn();
    transitionTheme(apply);
    expect(mock.start).not.toHaveBeenCalled();
    expect(apply).toHaveBeenCalledOnce();
  });

  it("aplica na captura e limpa ao terminar", async () => {
    const mock = mockTransition();
    const apply = vi.fn();
    transitionTheme(apply);
    expect(apply).not.toHaveBeenCalled();
    expect(document.documentElement).toHaveAttribute("data-theme-transition");
    mock.update();
    mock.ready.resolve();
    mock.finished.resolve();
    await mock.finished.promise;
    expect(apply).toHaveBeenCalledOnce();
    expect(document.documentElement).not.toHaveAttribute(
      "data-theme-transition",
    );
  });

  it("a escolha mais recente vence mesmo com callback antigo pendente", () => {
    const mock = mockTransition();
    const oldApply = vi.fn();
    const latestApply = vi.fn();
    transitionTheme(oldApply);
    transitionTheme(latestApply);
    mock.update();
    expect(mock.transition.skipTransition).toHaveBeenCalledOnce();
    expect(latestApply).toHaveBeenCalledOnce();
    expect(oldApply).not.toHaveBeenCalled();
    expect(mock.start).toHaveBeenCalledOnce();
  });

  it("conclui a escolha ao redimensionar", () => {
    const mock = mockTransition();
    const apply = vi.fn();
    transitionTheme(apply);
    window.dispatchEvent(new Event("resize"));
    mock.update();
    expect(apply).toHaveBeenCalledOnce();
    expect(mock.transition.skipTransition).toHaveBeenCalledOnce();
    expect(document.documentElement).not.toHaveAttribute(
      "data-theme-transition",
    );
  });

  it("recupera uma falha de captura", async () => {
    const mock = mockTransition();
    const apply = vi.fn();
    transitionTheme(apply);
    mock.ready.reject(new Error("capture failed"));
    await Promise.resolve();
    expect(apply).toHaveBeenCalledOnce();
    expect(document.documentElement).not.toHaveAttribute(
      "data-theme-transition",
    );
  });

  it("recupera erro síncrono da API", () => {
    const mock = mockTransition();
    mock.start.mockImplementation(() => {
      throw new Error("unavailable");
    });
    const apply = vi.fn();
    transitionTheme(apply);
    expect(apply).toHaveBeenCalledOnce();
    expect(document.documentElement).not.toHaveAttribute(
      "data-theme-transition",
    );
  });
});
