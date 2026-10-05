import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { UsuarioStatusDialog } from "./usuario-status-dialog";

function setup(acao = "INATIVAR", statusDepois = "INATIVO") {
  const request = vi.fn(async () => ({
    usuario: { email: "u@example.test", versao: 3 },
    acao,
    statusDepois,
    impacto: "digest",
  }));
  const onClose = vi.fn(),
    onSaved = vi.fn();
  render(
    <UsuarioStatusDialog
      id="u"
      request={request}
      onClose={onClose}
      onSaved={onSaved}
    />,
  );
  return { request, onClose, onSaved, user: userEvent.setup() };
}
afterEach(cleanup);
describe("confirmação de status", () => {
  it("cancelar a confirmação não grava", async () => {
    const { request, onClose, user } = setup();
    await screen.findByText(/ficará bloqueado/);
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(onClose).toHaveBeenCalled();
    expect(request).toHaveBeenCalledTimes(1);
  });
  it("envia motivo e escolha opcional somente após confirmar", async () => {
    const { request, onSaved, user } = setup();
    await user.type(
      await screen.findByLabelText("Motivo (opcional)"),
      "Vínculo encerrado",
    );
    const checkbox = screen.getByRole("checkbox", {
      name: "Encerrar sessões do ERP",
    });
    expect(checkbox).not.toBeChecked();
    await user.click(checkbox);
    await user.click(
      screen.getByRole("button", { name: "Confirmar inativação" }),
    );
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(request).toHaveBeenCalledWith("/u/status", "PATCH", {
      versao: 3,
      acao: "INATIVAR",
      impacto: "digest",
      confirmado: true,
      motivo: "Vínculo encerrado",
      revogarSessoes: true,
    });
  });
  it.each(["ATIVO", "AGUARDANDO_ACESSO"])(
    "mostra destino %s e reativa sem campos de inativação",
    async (destino) => {
      const { request, user } = setup("REATIVAR", destino);
      await screen.findByRole("button", { name: "Confirmar reativação" });
      expect(
        screen.queryByLabelText("Motivo (opcional)"),
      ).not.toBeInTheDocument();
      expect(
        screen.getByText(
          destino === "ATIVO" ? /voltará a ficar ativo/ : /aguardando acesso/,
        ),
      ).toBeVisible();
      await user.click(
        screen.getByRole("button", { name: "Confirmar reativação" }),
      );
      expect(request).toHaveBeenCalledWith("/u/status", "PATCH", {
        versao: 3,
        acao: "REATIVAR",
        impacto: "digest",
        confirmado: true,
      });
    },
  );
  it("conflito exige recarregar antes de nova confirmação", async () => {
    const { request, user } = setup();
    await screen.findByRole("button", { name: "Confirmar inativação" });
    request.mockRejectedValueOnce(new Error("O impacto mudou."));
    await user.click(
      screen.getByRole("button", { name: "Confirmar inativação" }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "O impacto mudou.",
    );
    expect(
      screen.queryByRole("button", { name: "Confirmar inativação" }),
    ).not.toBeInTheDocument();
    await user.click(
      screen.getByRole("button", { name: "Recarregar usuário" }),
    );
    expect(
      await screen.findByRole("button", { name: "Confirmar inativação" }),
    ).toBeEnabled();
  });
});
