import type { Metadata } from "next";

import { CadastroPublicoForm } from "@/modules/auth/cadastro-publico/components/cadastro-publico-form";
import { AuthPageFrame } from "@/modules/auth/components/auth-page-frame";

export const metadata: Metadata = {
  title: "Criar cadastro | CIFRA OS",
  description: "Solicite seu acesso ao sistema interno da CIFRA.",
};

export default function CadastroPage() {
  return (
    <AuthPageFrame description="Informe seu estado de lotação e confirme seu e-mail para solicitar acesso.">
      <CadastroPublicoForm />
    </AuthPageFrame>
  );
}
