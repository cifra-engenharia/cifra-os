import { describe, expect, it, vi } from "vitest";

import { changeMandatoryPassword } from "./change-password.service";

describe("changeMandatoryPassword", () => {
  it("valida a política antes de alterar no Auth e libera somente depois", async () => {
    const calls: string[] = [];
    const dependencies = {
      validatePassword: vi.fn(async () => {
        calls.push("policy");
      }),
      updatePassword: vi.fn(async () => {
        calls.push("auth");
      }),
      complete: vi.fn(async () => {
        calls.push("database");
      }),
    };
    await changeMandatoryPassword(
      { password: "nova-senha-forte", confirmation: "nova-senha-forte" },
      dependencies,
    );
    expect(calls).toEqual(["policy", "auth", "database"]);
  });

  it("não libera acesso se a alteração no Auth falhar", async () => {
    const dependencies = {
      validatePassword: vi.fn(),
      updatePassword: vi.fn().mockRejectedValue(new Error("falha")),
      complete: vi.fn(),
    };
    await expect(
      changeMandatoryPassword(
        { password: "nova-senha-forte", confirmation: "nova-senha-forte" },
        dependencies,
      ),
    ).rejects.toThrow();
    expect(dependencies.complete).not.toHaveBeenCalled();
  });

  it("rejeita senhas diferentes", async () => {
    const dependencies = {
      validatePassword: vi.fn(),
      updatePassword: vi.fn(),
      complete: vi.fn(),
    };
    await expect(
      changeMandatoryPassword(
        { password: "abc", confirmation: "xyz" },
        dependencies,
      ),
    ).rejects.toThrow();
    expect(dependencies.updatePassword).not.toHaveBeenCalled();
  });
});
