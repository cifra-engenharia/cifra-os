import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
const update = vi.hoisted(() => vi.fn());
vi.mock("@/core/supabase/proxy", () => ({ updateSupabaseSession: update }));
import { proxy } from "./proxy";
beforeEach(() => update.mockReset());
describe("exceção exata do processador SMTP", () => {
  it("não renova sessão na rota autenticada por Bearer", () => {
    proxy(
      new NextRequest("http://localhost/api/internal/notificacoes/processar"),
    );
    expect(update).not.toHaveBeenCalled();
  });
  it.each([
    "/api/internal/notificacoes/processar/outra",
    "/api/internal/notificacoes",
    "/api/notificacoes",
    "/dashboard",
  ])("mantém renovação em %s", (path) => {
    proxy(new NextRequest(`http://localhost${path}`));
    expect(update).toHaveBeenCalledOnce();
  });
});
