import "server-only";

export class SecretError extends Error {
  constructor(code: "DENIED" | "INVALID" | "UNAVAILABLE") {
    super(
      {
        DENIED: "Acesso ao secret negado.",
        INVALID: "Operação de secret inválida.",
        UNAVAILABLE: "Secret indisponível.",
      }[code],
    );
    this.name = "SecretError";
  }
}
