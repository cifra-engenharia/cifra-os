import type { Metadata } from "next";

import { CadastroPublicoForm } from "@/modules/auth/cadastro-publico/components/cadastro-publico-form";
import { AccessFrame } from "@/modules/auth/components/access-frame";

export const metadata: Metadata = {
  title: "Criar cadastro | CIFRA OS",
  description: "Solicite seu acesso ao sistema interno da CIFRA.",
};

export default function CadastroPage() {
  return (
    <AccessFrame>
      <CadastroPublicoForm />
    </AccessFrame>
  );
}
