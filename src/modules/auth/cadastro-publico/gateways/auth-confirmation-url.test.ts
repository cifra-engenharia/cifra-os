import { describe, expect, it } from "vitest";

import { buildCadastroConfirmationUrl } from "./auth-confirmation-url";

describe("buildCadastroConfirmationUrl", () => {
  it("compõe a rota de confirmação a partir da APP_URL", () => {
    expect(
      buildCadastroConfirmationUrl(() => "https://erp.cifraengenharia.com.br"),
    ).toBe("https://erp.cifraengenharia.com.br/auth/confirm");

    expect(buildCadastroConfirmationUrl(() => "http://localhost:3000")).toBe(
      "http://localhost:3000/auth/confirm",
    );
  });
});
