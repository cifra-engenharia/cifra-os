import type { Metadata } from "next";

import { AuthPageFrame } from "@/modules/auth/components/auth-page-frame";
import { LoginForm } from "@/modules/auth/login/components/login-form";

export const metadata: Metadata = {
  title: "Entrar | CIFRA OS",
};

export default function LoginPage() {
  return (
    <AuthPageFrame
      introduction="Acesse seu ambiente de trabalho."
      description="Entre com suas credenciais para acessar os módulos liberados para o seu perfil."
      footnote="Seu acesso é protegido e vinculado à sua conta corporativa."
    >
      <LoginForm />
    </AuthPageFrame>
  );
}
