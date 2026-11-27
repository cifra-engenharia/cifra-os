import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthorizationError } from "@/modules/auth/authorization/authorization.errors";

const { requirePermission, redirect } = vi.hoisted(() => ({
  requirePermission: vi.fn(),
  redirect: vi.fn(),
}));
vi.mock("next/navigation", () => ({ redirect }));
vi.mock("next/headers", () => ({
  headers: vi.fn().mockResolvedValue(new Headers()),
}));
vi.mock("@/modules/auth/authorization/authorization.server", () => ({
  requirePermission,
}));

import { requireAdminPagePermission } from "./page-correlation";

describe("correlação das páginas administrativas", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    redirect.mockImplementation(() => {
      throw new Error("NEXT_REDIRECT");
    });
  });

  it("mantém a permissão solicitada e continua quando autorizado", async () => {
    const log = vi.spyOn(console, "info").mockImplementation(() => {});
    requirePermission.mockResolvedValueOnce({ id: "executor" });
    try {
      await requireAdminPagePermission(
        "admin.usuarios.visualizar",
        "usuarios.page",
      );
      expect(requirePermission).toHaveBeenCalledExactlyOnceWith(
        "admin.usuarios.visualizar",
      );
      expect(redirect).not.toHaveBeenCalled();
      expect(JSON.parse(log.mock.calls.at(-1)![0] as string)).toMatchObject({
        outcome: "completed",
      });
    } finally {
      log.mockRestore();
    }
  });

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
      expect(redirect).not.toHaveBeenCalled();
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

  it("registra recusa como WARN e interrompe a página com destino fixo de acesso negado", async () => {
    const log = vi.spyOn(console, "info").mockImplementation(() => {});
    const error = new AuthorizationError("ACCESS_DENIED");
    requirePermission.mockRejectedValueOnce(error);
    try {
      await expect(
        requireAdminPagePermission(
          "admin.usuarios.visualizar",
          "usuarios.page",
        ),
      ).rejects.toThrow("NEXT_REDIRECT");
      expect(redirect).toHaveBeenCalledExactlyOnceWith(
        "/administracao/acesso-negado",
      );
      expect(JSON.parse(log.mock.calls.at(-1)![0] as string)).toMatchObject({
        level: "WARN",
        outcome: "failed",
      });
    } finally {
      log.mockRestore();
    }
  });

  it.each(["AUTHENTICATION_REQUIRED", "AUTHORIZATION_UNAVAILABLE"] as const)(
    "não confunde %s com falta de permissão",
    async (code) => {
      const log = vi.spyOn(console, "info").mockImplementation(() => {});
      const error = new AuthorizationError(code);
      requirePermission.mockRejectedValueOnce(error);
      try {
        await expect(
          requireAdminPagePermission(
            "admin.usuarios.visualizar",
            "usuarios.page",
          ),
        ).rejects.toBe(error);
        expect(redirect).not.toHaveBeenCalled();
      } finally {
        log.mockRestore();
      }
    },
  );
});
