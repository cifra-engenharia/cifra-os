import { expect, it, vi } from "vitest";
import { AuthorizationError } from "@/modules/auth/authorization/authorization.errors";
import { requirePermission } from "@/modules/auth/authorization/authorization.server";
import { PATCH } from "./route";

vi.mock("@/core/database/prisma", () => ({ prisma: {} }));
vi.mock("@/core/supabase/admin", () => ({
  createSupabaseAdminClient: vi.fn(),
}));
vi.mock("@/modules/auth/authorization/authorization.server", () => ({
  requirePermission: vi.fn(),
}));

const context = { params: Promise.resolve({ id: crypto.randomUUID() }) };
function request() {
  return new Request("http://localhost/funcionario", {
    method: "PATCH",
    body: JSON.stringify({ versao: 1 }),
  });
}

it("exige permissão de edição antes de processar o corpo", async () => {
  vi.mocked(requirePermission).mockRejectedValueOnce(
    new AuthorizationError("ACCESS_DENIED"),
  );
  expect((await PATCH(request(), context)).status).toBe(403);
  expect(requirePermission).toHaveBeenCalledWith("admin.usuarios.editar");
});

it("exige null explícito para remover o vínculo", async () => {
  vi.mocked(requirePermission).mockResolvedValueOnce({
    usuarioId: crypto.randomUUID(),
    tipoUsuario: "ADMIN",
    identificacao: "Admin",
  } as Awaited<ReturnType<typeof requirePermission>>);
  expect((await PATCH(request(), context)).status).toBe(400);
});
