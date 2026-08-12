import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { PageContainer } from "./page-container";

describe("PageContainer", () => {
  it("padroniza largura e espaçamento das views privadas", () => {
    render(<PageContainer>Conteúdo da página</PageContainer>);

    expect(screen.getByText("Conteúdo da página")).toHaveClass(
      "mx-auto",
      "w-full",
      "max-w-[1400px]",
      "space-y-6",
      "px-4",
      "py-6",
      "sm:px-6",
      "lg:px-8",
    );
  });

  it("aceita classes adicionais sem remover o padrão", () => {
    render(
      <PageContainer className="animate-pulse" aria-label="Carregando página">
        Carregando
      </PageContainer>,
    );

    expect(screen.getByLabelText("Carregando página")).toHaveClass(
      "max-w-[1400px]",
      "animate-pulse",
    );
  });
});
