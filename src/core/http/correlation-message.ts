export function withCorrelationId(message: string, correlationId: unknown) {
  return typeof correlationId === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      correlationId,
    )
    ? `${message} Código de rastreamento: ${correlationId}.`
    : message;
}
