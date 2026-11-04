import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it } from "vitest";
import { UsuarioDetailDrawer } from "./usuario-detail-drawer";
import { usuarioQueryKeys } from "../usuarios.queries";

afterEach(cleanup);
it("mantém apenas um modal ativo e permite editar a confirmação fora do drawer", async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity, retry: false } },
  });
  client.setQueryData(usuarioQueryKeys.detail("target"), {
    id: "target",
    email: "pessoa@empresa.test",
    tipo: "REGULAR",
    status: "ATIVO",
    funcionario: null,
    perfis: [],
    permissoesEfetivas: [],
    ultimoLogin: null,
    senhaTemporaria: null,
    historico: [],
    capabilities: { redefinirSenha: true },
  });
  render(
    <QueryClientProvider client={client}>
      <UsuarioDetailDrawer id="target" label="Pessoa" />
    </QueryClientProvider>,
  );
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Detalhes" }));
  expect(
    await screen.findByRole("heading", { name: "Detalhes do usuário" }),
  ).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Redefinir senha" }));
  await waitFor(() =>
    expect(
      screen.queryByRole("heading", {
        name: "Detalhes do usuário",
        hidden: true,
      }),
    ).not.toBeInTheDocument(),
  );
  await user.type(screen.getByLabelText("Motivo (opcional)"), "Pedido local");
  expect(screen.getByLabelText("Motivo (opcional)")).toHaveValue(
    "Pedido local",
  );
  expect(screen.getByLabelText("Motivo (opcional)")).toHaveFocus();
  await user.click(screen.getByRole("checkbox"));
  expect(
    screen.getByRole("button", { name: "Confirmar redefinição" }),
  ).toBeEnabled();
  await user.click(screen.getByRole("button", { name: "Cancelar" }));
  expect(
    await screen.findByRole("heading", { name: "Detalhes do usuário" }),
  ).toBeVisible();
});
