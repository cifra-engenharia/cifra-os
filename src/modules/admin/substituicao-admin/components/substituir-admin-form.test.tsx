import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { SubstituirAdminForm } from "./substituir-admin-form";
import { AssumirAdminForm } from "./assumir-admin-form";
import { presentAdminTransfer } from "../substituicao-admin.presentation";
import type { AdminTransfer } from "../substituicao-admin.contracts";
import userEvent from "@testing-library/user-event";
import { adminTransferAction } from "../substituicao-admin.actions";
vi.mock("../substituicao-admin.actions", () => ({
  adminTransferAction: vi.fn(),
  assumeAdminAction: vi.fn(),
}));
afterEach(cleanup);

describe("formulários da substituição", () => {
  it("renova a chave depois de cancelar e permite preparar outra candidatura sem recarregar", async () => {
    const first = randomUUID(),
      next = randomUUID();
    const operation = {
      id: first,
      email: "novo@cifraengenharia.com.br",
      status: "PRONTA" as const,
      versao: 2,
      geracao: 1,
      expiraEm: new Date(Date.now() + 24 * 60 * 60_000).toISOString(),
      credencialExpiraEm: new Date(Date.now() + 30 * 60_000).toISOString(),
      inconsistente: false,
      emExecucao: false,
    };
    vi.mocked(adminTransferAction)
      .mockResolvedValueOnce({
        operation,
        password: "Temporaria!321",
        novaOperacaoId: randomUUID(),
      })
      .mockResolvedValueOnce({
        operation: { ...operation, status: "CANCELADA", versao: 3 },
        novaOperacaoId: next,
      });
    render(<SubstituirAdminForm initial={null} novaOperacaoId={first} />);
    const user = userEvent.setup();
    fireEvent.change(screen.getByLabelText("E-mail do novo Admin"),{target:{value:operation.email}});
    fireEvent.change(screen.getByLabelText("Confirmar e-mail"),{target:{value:operation.email}});
    await user.click(
      screen.getByRole("button", { name: "Preparar substituição" }),
    );
    expect(await screen.findByText("Temporaria!321")).toBeVisible();
    await user.click(
      screen.getByRole("checkbox", {
        name: "Confirmo o cancelamento desta candidatura",
      }),
    );
    await user.click(
      screen.getByRole("button", { name: "Cancelar candidatura" }),
    );
    const prepare = await screen.findByRole("button", {
      name: "Preparar substituição",
    });
    expect(
      prepare.closest("form")!.querySelector('input[name="operacaoId"]'),
    ).toHaveValue(next);
    expect(screen.queryByText("Temporaria!321")).not.toBeInTheDocument();
  });
  it("exige e-mail e repetição e explica conta separada e prazo", () => {
    render(
      <SubstituirAdminForm initial={null} novaOperacaoId={randomUUID()} />,
    );
    expect(screen.getByLabelText("E-mail do novo Admin")).toHaveAttribute(
      "type",
      "email",
    );
    expect(screen.getByLabelText("Confirmar e-mail")).toBeRequired();
    expect(
      screen.getByText(/Uma conta existente não será convertida/),
    ).toBeVisible();
    expect(
      screen.getByRole("button", { name: "Preparar substituição" }),
    ).toBeEnabled();
  });
  it("atualização e reemissão não exigem marcar o cancelamento", () => {
    render(
      <SubstituirAdminForm
        initial={{
          id: randomUUID(),
          email: "novo@cifraengenharia.com.br",
          versao: 2,
          geracao: 1,
          status: "PRONTA",
          expiraEm: new Date().toISOString(),
          credencialExpiraEm: new Date().toISOString(),
          inconsistente: false,
          emExecucao: false,
        }}
        novaOperacaoId={randomUUID()}
      />,
    );
    const update = screen
      .getByRole("button", { name: "Atualizar e retomar" })
      .closest("form")!;
    expect(update.querySelector('input[type="checkbox"]')).toBeNull();
    expect(
      screen
        .getByRole("button", { name: "Cancelar candidatura" })
        .closest("form")!
        .querySelector('input[type="checkbox"]'),
    ).toBeRequired();
  });
  it("restrita oferece só senha definitiva, confirmação e posse, com autofill correto", () => {
    render(
      <AssumirAdminForm
        operacaoId={randomUUID()}
        versao={2}
        email="novo@cifraengenharia.com.br"
        expiraEm={new Date().toISOString()}
      />,
    );
    expect(screen.getByLabelText("Nova senha")).toHaveAttribute(
      "autocomplete",
      "new-password",
    );
    expect(screen.getByLabelText("Confirmar nova senha")).toBeRequired();
    expect(screen.getByRole("checkbox")).toBeRequired();
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
  });
  it("a apresentação nunca expõe HMAC, identidade Auth, reserva ou requestId", () => {
    const view = presentAdminTransfer({
      id: randomUUID(),
      email: "novo@cifraengenharia.com.br",
      status: "PRONTA",
      versao: 2,
      geracao: 1,
      expiraEm: new Date(),
      credencialExpiraEm: null,
      senhaHmac: "segredo",
      authUserId: "auth-secreto",
      requestId: "request-secreto",
      execucaoId: "execucao-secreta",
    } as AdminTransfer);
    const serialized = JSON.stringify(view);
    for (const value of [
      "segredo",
      "auth-secreto",
      "request-secreto",
      "execucao-secreta",
    ])
      expect(serialized).not.toContain(value);
  });
});
