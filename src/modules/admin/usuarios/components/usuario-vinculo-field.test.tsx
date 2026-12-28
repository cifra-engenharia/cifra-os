import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { UsuarioVinculoField } from "./usuario-vinculo-field";

const request = vi.hoisted(() => vi.fn());
vi.mock("@/modules/auth/incorporacao/fetch-with-access-context", () => ({
  fetchWithAccessContext: request,
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

it.each(["Vincular funcionário", "Alterar vínculo", "Desvincular funcionário"])(
  "%s exige confirmação e envia a versão exibida",
  async (action) => {
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
    const user = userEvent.setup();
    const remove = action === "Desvincular funcionário";
    const current = { id: "1", nome: "Ana", disponivel: false };
    const target = { id: "2", nome: "Paula", disponivel: true };
    request.mockResolvedValue({ ok: true });
    render(
      <QueryClientProvider client={new QueryClient()}>
        <UsuarioVinculoField
          user={{
            id: "usuario",
            email: "usuario@example.test",
            funcionario: action === "Vincular funcionário" ? null : current,
          }}
          versao={3}
          funcionarios={[current, target]}
        />
      </QueryClientProvider>,
    );
    await user.click(screen.getByRole("button", { name: action }));
    if (!remove) {
      expect(screen.getByText("Confirmar vínculo")).toBeDisabled();
      await user.click(
        screen.getByRole("combobox", { name: "Funcionário do RH" }),
      );
      expect(screen.queryByRole("option", { name: "Ana" })).toBeNull();
      await user.click(screen.getByRole("option", { name: "Paula" }));
    }
    expect(request).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: /Confirmar/ }));
    expect(request).toHaveBeenCalledWith(
      "/api/administracao/usuarios/usuario/funcionario",
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({ versao: 3, funcionarioId: remove ? null : "2" }),
      }),
    );
  },
);
