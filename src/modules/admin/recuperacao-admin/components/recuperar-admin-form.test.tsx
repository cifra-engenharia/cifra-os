import { randomUUID } from "node:crypto";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RecuperarAdminForm } from "./recuperar-admin-form";
const mocks = vi.hoisted(() => ({ recover: vi.fn() }));
vi.mock("../recuperacao-admin.actions", () => ({
  recoverAdminAction: mocks.recover,
}));
afterEach(cleanup);
beforeEach(() => {
  vi.resetAllMocks();
});
function mount() {
  return render(
    <RecuperarAdminForm
      expectedAdminId={randomUUID()}
      requestId={randomUUID()}
    />,
  );
}
describe("tela de recuperação", () => {
  it("exige confirmação dos efeitos e não permite selecionar o alvo", async () => {
    const user = userEvent.setup();
    mount();
    expect(
      screen.getByRole("checkbox", { name: /Confirmo a recuperação/ }),
    ).toBeRequired();
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
    await user.click(
      screen.getByRole("button", { name: "Gerar senha temporária" }),
    );
    expect(mocks.recover).not.toHaveBeenCalled();
  });
  it("mostra senha somente no resultado original e não persiste no navegador", async () => {
    const user = userEvent.setup();
    mocks.recover.mockResolvedValue({
      status: "EMITIDA",
      password: "synthetic-secret",
      expiresAt: "2026-11-03T13:00:00Z",
    });
    const { unmount } = mount();
    await user.click(screen.getByRole("checkbox"));
    await user.click(
      screen.getByRole("button", { name: "Gerar senha temporária" }),
    );
    expect(await screen.findByText("synthetic-secret")).toBeInTheDocument();
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    unmount();
    mount();
    expect(screen.queryByText("synthetic-secret")).not.toBeInTheDocument();
  });
  it("mantém o UUID no retry após resposta perdida e oferece nova emissão explícita", async () => {
    const user = userEvent.setup();
    mount();
    mocks.recover.mockRejectedValueOnce(new Error("network"));
    mocks.recover.mockResolvedValueOnce({ status: "JA_PROCESSADA" });
    await user.click(screen.getByRole("checkbox"));
    await user.click(
      screen.getByRole("button", { name: "Gerar senha temporária" }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /Não foi possível/,
    );
    await user.click(screen.getByRole("checkbox"));
    await user.click(
      screen.getByRole("button", { name: "Gerar senha temporária" }),
    );
    await waitFor(() => expect(mocks.recover).toHaveBeenCalledTimes(2));
    const [first, second] = mocks.recover.mock.calls.map(([data]) =>
      data.get("requestId"),
    );
    expect(first).toBe(second);
    expect(await screen.findByText(/já foi processada/)).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Preparar nova emissão" }),
    ).toHaveAttribute("href", "/administracao/recuperar-admin");
  });
});
