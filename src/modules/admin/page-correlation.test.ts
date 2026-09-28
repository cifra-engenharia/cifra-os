import { describe, expect, it, vi } from "vitest";

const { requirePermission } = vi.hoisted(() => ({
  requirePermission: vi.fn(),
}));
vi.mock("next/headers", () => ({
  headers: vi.fn().mockResolvedValue(new Headers()),
}));
vi.mock("@/modules/auth/authorization/authorization.server", () => ({
  requirePermission,
}));

import { requireAdminPagePermission } from "./page-correlation";

describe("correlação das páginas administrativas", () => {
  it("inicia antes da autorização e registra falha sem expor o erro", async () => {
    const log = vi.spyOn(console, "info").mockImplementation(() => {});
    requirePermission.mockRejectedValueOnce(new Error("detalhe secreto"));
    try {
      await expect(
        requireAdminPagePermission(
          "admin.dashboard.visualizar",
          "dashboard.page",
        ),
      ).rejects.toThrow();
      const events = log.mock.calls.map(([entry]) =>
        JSON.parse(entry as string),
      );
      expect(events.map((event) => event.outcome)).toEqual([
        "started",
        "failed",
      ]);
      expect(events[0].correlationId).toBe(events[1].correlationId);
      expect(JSON.stringify(events)).not.toContain("detalhe secreto");
    } finally {
      log.mockRestore();
    }
  });
});
