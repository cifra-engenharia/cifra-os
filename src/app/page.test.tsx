import { describe, expect, it, vi } from "vitest";

import Home from "./(private)/page";

const redirect = vi.hoisted(() => vi.fn());

vi.mock("next/navigation", () => ({ redirect }));
vi.mock("@/modules/auth/lotacao/lotacao.server", () => ({
  requireLotacao: vi.fn(),
}));

describe("Página inicial privada", () => {
  it("encaminha o acesso pela raiz para Portais", async () => {
    await Home();
    expect(redirect).toHaveBeenCalledWith("/portais");
  });
});
