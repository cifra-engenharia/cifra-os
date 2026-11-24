import { expect, it, vi } from "vitest";
import NovoPortalPage from "@/app/(private)/gti/portais/novo/page";
import { AuthorizationError } from "@/modules/auth/authorization/authorization.errors";
import {
  requirePermission,
  hasPermission,
} from "@/modules/auth/authorization/authorization.server";
import { gerenciar, visualizar } from "./portais.service";

vi.mock("@/modules/auth/authorization/authorization.server", () => ({
  requirePermission: vi.fn(),
  hasPermission: vi.fn(),
}));
it("oculta o cadastro de quem não tem a permissão de edição", async () => {
  vi.mocked(requirePermission).mockRejectedValueOnce(
    new AuthorizationError("ACCESS_DENIED"),
  );
  await expect(NovoPortalPage()).rejects.toMatchObject({
    digest: "NEXT_HTTP_ERROR_FALLBACK;404",
  });
  expect(requirePermission).toHaveBeenCalledWith(gerenciar);
  expect(hasPermission).not.toHaveBeenCalled();
});
it("abre o cadastro para quem pode editar sem permissão de consulta", async () => {
  vi.mocked(requirePermission).mockResolvedValueOnce(
    {} as Awaited<ReturnType<typeof requirePermission>>,
  );
  vi.mocked(hasPermission).mockResolvedValueOnce(false);
  const page = await NovoPortalPage();
  expect(hasPermission).toHaveBeenCalledWith(visualizar);
  expect(page.props.children.props.podeConsultar).toBe(false);
});
