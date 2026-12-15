import { it, expect } from "vitest";
import { getUsuarioInitials } from "./usuario-foto";
it("usa iniciais ou identificação padrão", () => {
  expect(getUsuarioInitials("Maria da Silva")).toBe("MS");
  expect(getUsuarioInitials("Ana")).toBe("AN");
  expect(getUsuarioInitials(null)).toBe("UR");
});
