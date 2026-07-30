import { getAppUrl } from "@/core/config/env-server";

type AppUrlProvider = () => string;

export function buildCadastroConfirmationUrl(
  appUrlProvider: AppUrlProvider = getAppUrl,
): string {
  return new URL("/auth/confirm", `${appUrlProvider()}/`).toString();
}
