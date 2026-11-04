import { requireAdminPagePermission } from "@/modules/admin/page-correlation";
import { SmtpSecretPage } from "@/modules/admin/secrets/components/smtp-secret-page";

export const metadata = { title: "Senha SMTP | CIFRA OS" };
export default async function SmtpPage() {
  await requireAdminPagePermission("admin.secrets.gerenciar", "secrets.page");
  return <SmtpSecretPage />;
}
