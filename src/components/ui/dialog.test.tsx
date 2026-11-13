import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "./dialog";

afterEach(cleanup);

function expectDefaultClasses() {
  expect(screen.getByRole("dialog")).toHaveClass(
    "flex",
    "max-h-[calc(100dvh-2rem)]",
    "w-full",
    "max-w-2xl",
    "flex-col",
    "overflow-hidden",
    "rounded-2xl",
    "border",
    "border-border",
    "bg-surface",
    "text-foreground",
    "shadow-2xl",
    "shadow-slate-950/20",
    "outline-none",
  );
  expect(
    screen.getByRole("heading", { name: "Conferir alteração" }),
  ).toHaveClass("text-xl", "font-semibold");
  expect(screen.getByText("Confira os dados antes de continuar.")).toHaveClass(
    "text-sm",
    "text-muted",
  );
}

describe("composição de classes do Dialog", () => {
  it("preserva as classes padrão quando className é omitido", async () => {
    render(
      <Dialog open>
        <DialogContent>
          <DialogTitle>Conferir alteração</DialogTitle>
          <DialogDescription>
            Confira os dados antes de continuar.
          </DialogDescription>
        </DialogContent>
      </Dialog>,
    );

    await screen.findByRole("dialog");
    expectDefaultClasses();
  });

  it("adiciona classes estáticas sem remover as classes padrão", async () => {
    render(
      <Dialog open>
        <DialogContent className="conteudo-personalizado">
          <DialogTitle className="titulo-personalizado">
            Conferir alteração
          </DialogTitle>
          <DialogDescription className="descricao-personalizada">
            Confira os dados antes de continuar.
          </DialogDescription>
        </DialogContent>
      </Dialog>,
    );

    expect(await screen.findByRole("dialog")).toHaveClass(
      "conteudo-personalizado",
    );
    expect(screen.getByRole("heading")).toHaveClass("titulo-personalizado");
    expect(
      screen.getByText("Confira os dados antes de continuar."),
    ).toHaveClass("descricao-personalizada");
    expectDefaultClasses();
  });

  it("repassa o estado às funções e compõe seu resultado com as classes padrão", async () => {
    const contentState = vi.fn();
    const titleState = vi.fn();
    const descriptionState = vi.fn();

    render(
      <Dialog open>
        <DialogContent
          className={(state) => {
            contentState(state);
            return state.open ? "conteudo-aberto" : "conteudo-fechado";
          }}
        >
          <DialogTitle
            className={(state) => {
              titleState(state);
              return "titulo-funcional";
            }}
          >
            Conferir alteração
          </DialogTitle>
          <DialogDescription
            className={(state) => {
              descriptionState(state);
              return "descricao-funcional";
            }}
          >
            Confira os dados antes de continuar.
          </DialogDescription>
        </DialogContent>
      </Dialog>,
    );

    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveClass("conteudo-aberto");
    expect(dialog).not.toHaveClass("conteudo-fechado");
    expect(contentState).toHaveBeenCalledWith(
      expect.objectContaining({
        open: true,
        nested: false,
        nestedDialogOpen: false,
      }),
    );
    expect(titleState).toHaveBeenCalledWith({});
    expect(descriptionState).toHaveBeenCalledWith({});
    expect(screen.getByRole("heading")).toHaveClass("titulo-funcional");
    expect(
      screen.getByText("Confira os dados antes de continuar."),
    ).toHaveClass("descricao-funcional");
    expectDefaultClasses();
  });
});
