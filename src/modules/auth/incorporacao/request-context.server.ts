import "server-only";

import { headers } from "next/headers";
import { CONTEXTO_ACESSO, METODO_REQUISICAO } from "./incorporacao";

type RequestContext = {
  requiresMatchingContext: boolean;
  presentedContext: string | null;
  incorporation?: {
    operatorId: string;
    operatorEmail: string;
    targetId: string;
    email: string;
  };
};

const contexts = new WeakMap<object, RequestContext>();

export async function accessRequestContext(): Promise<RequestContext> {
  const incoming = await headers();
  const existing = contexts.get(incoming);
  if (existing) return existing;
  const method = incoming.get(METODO_REQUISICAO);
  const context: RequestContext = {
    requiresMatchingContext:
      incoming.has(CONTEXTO_ACESSO) ||
      method === "POST" ||
      method === "PUT" ||
      method === "PATCH" ||
      method === "DELETE",
    presentedContext: incoming.get(CONTEXTO_ACESSO) || null,
  };
  contexts.set(incoming, context);
  return context;
}

export async function registerFormAccessContext(formData: FormData) {
  if (!formData.has(CONTEXTO_ACESSO)) return;
  const value = formData.get(CONTEXTO_ACESSO);
  formData.delete(CONTEXTO_ACESSO);
  await registerExplicitAccessContext(value);
}

export async function registerExplicitAccessContext(value: unknown) {
  const context = await accessRequestContext();
  context.requiresMatchingContext = true;
  context.presentedContext = typeof value === "string" && value ? value : null;
}

export async function currentAuditIncorporation() {
  try {
    return (await accessRequestContext()).incorporation;
  } catch {
    // Background jobs and standalone repositories have no HTTP request.
    return undefined;
  }
}
