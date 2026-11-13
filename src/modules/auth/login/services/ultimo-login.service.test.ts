import { afterEach, describe, expect, it, vi } from "vitest";
import { RegistrarUltimoLoginService } from "./ultimo-login.service";

afterEach(() => vi.useRealTimers());
describe("último login operacional", () => {
  it("usa o instante do servidor e o usuário autorizado", async () => {
    vi.useFakeTimers();
    const at = new Date("2026-11-13T14:00:00Z");
    vi.setSystemTime(at);
    const repository = { registrar: vi.fn().mockResolvedValue(undefined) };
    const diagnose = vi.fn();
    await new RegistrarUltimoLoginService(repository, diagnose).execute(
      "interno",
    );
    expect(repository.registrar).toHaveBeenCalledWith("interno", at);
    expect(diagnose).not.toHaveBeenCalled();
  });
  it("preserva acesso quando persistência e diagnóstico falham", async () => {
    const repository = {
      registrar: vi.fn().mockRejectedValue(new Error("segredo")),
    };
    const diagnose = vi.fn().mockRejectedValue(new Error("logger"));
    await expect(
      new RegistrarUltimoLoginService(repository, diagnose).execute("interno"),
    ).resolves.toBeUndefined();
    expect(diagnose).toHaveBeenCalledWith();
  });
});
