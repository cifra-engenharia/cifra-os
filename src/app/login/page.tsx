import type { Metadata } from "next";

import { LoginForm } from "@/modules/auth/login/components/login-form";

export const metadata: Metadata = {
  title: "Entrar | CIFRA OS",
};

export default function LoginPage() {
  return <LoginForm />;
}
