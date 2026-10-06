import { describe, expect, it, vi } from "vitest";
import { AuthorizationError } from "@/modules/auth/authorization/authorization.errors";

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
      expect(events.map((event) => event.level)).toEqual(["INFO", "ERROR"]);
      expect(JSON.stringify(events)).not.toContain("detalhe secreto");
    } finally {
      log.mockRestore();
    }
  });

  it("classifica recusa de acesso como WARN e preserva o erro de autorização", async () => {
    const log = vi.spyOn(console, "info").mockImplementation(() => {});
    const error = new AuthorizationError("ACCESS_DENIED");
    requirePermission.mockRejectedValueOnce(error);
    try {
      await expect(
        requireAdminPagePermission(
          "admin.usuarios.visualizar",
          "usuarios.page",
        ),
      ).rejects.toBe(error);
      expect(JSON.parse(log.mock.calls.at(-1)![0] as string)).toMatchObject({
        level: "WARN",
        outcome: "failed",
      });
    } finally {
      log.mockRestore();
    }
  });
});
