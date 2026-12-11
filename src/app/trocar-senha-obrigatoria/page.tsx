import { redirect } from "next/navigation";

import { ChangePasswordForm } from "@/modules/auth/senha-temporaria/change-password-form";
import { createSessionRuntime } from "@/modules/auth/session/runtime";

export default async function MandatoryPasswordChangePage() {
  const access = await (await createSessionRuntime()).resolveAccess.execute();
  if (access.status === "NAO_AUTENTICADO" || access.status === "BLOQUEADO")
    redirect("/login");
  if (access.status !== "TROCA_SENHA_OBRIGATORIA") redirect("/portais");
  return (
    <main className="min-h-screen bg-background px-4">
      <ChangePasswordForm />
    </main>
  );
}
