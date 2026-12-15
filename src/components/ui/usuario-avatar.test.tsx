import { render, screen, waitFor, cleanup } from "@testing-library/react";
import { afterEach, it, vi, expect } from "vitest";
import { UsuarioAvatar } from "./usuario-avatar";
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
it("consulta somente a rota privada e usa iniciais na falha", async () => {
  const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 404 }));
  vi.stubGlobal("fetch", fetch);
  const view = render(<UsuarioAvatar nome="Maria Silva" />);
  expect(fetch).not.toHaveBeenCalled();
  view.rerender(<UsuarioAvatar nome="Maria Silva" fotoId="usuario" />);
  await waitFor(() =>
    expect(fetch).toHaveBeenCalledWith(
      "/api/usuarios/usuario/foto",
      expect.anything(),
    ),
  );
  expect(screen.getByText("MS")).toBeInTheDocument();
  expect(document.querySelector("img")).toBeNull();
});
