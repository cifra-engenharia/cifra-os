export const CIFRA_LOGO_CID = "marca.cifra-os@cifra-os.local";

function escapeHtml(value: string): string {
  return value.replace(
    /[&<>"']/g,
    (character) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[character]!,
  );
}

/** Fixed presentation only: the event remains the source of the message text. */
export function renderEmailInstitucional(input: {
  titulo: string;
  conteudo: string;
  appUrl: string;
  cadastroUsuarioId?: string;
}): string {
  let appUrl: URL;
  try {
    appUrl = new URL(input.appUrl);
    if (
      !["https:", "http:"].includes(appUrl.protocol) ||
      appUrl.username ||
      appUrl.password
    ) {
      throw new Error();
    }
  } catch {
    throw new Error("URL do CIFRA OS inválida.");
  }
  if (input.cadastroUsuarioId) {
    appUrl = new URL(
      `/gti/usuarios/${encodeURIComponent(input.cadastroUsuarioId)}/perfis`,
      appUrl,
    );
  }
  const text = (value: string) => escapeHtml(value).replace(/\r?\n/g, "<br>");
  const separator = input.conteudo.indexOf(". ");
  const introducao =
    separator < 0 ? input.conteudo : input.conteudo.slice(0, separator + 1);
  const orientacao = separator < 0 ? "" : input.conteudo.slice(separator + 2);

  return `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(input.titulo)}</title>
  <style>
    @media only screen and (max-width: 600px) {
      .email-outer { padding: 16px 8px !important; }
      .email-content { padding: 28px 24px !important; }
      .email-header { padding: 24px !important; }
      .email-title { font-size: 27px !important; line-height: 34px !important; }
    }
  </style>
</head>
<body style="margin:0;padding:0;background-color:#f1f2f4;color:#292929;font-family:Arial,Helvetica,sans-serif;-webkit-text-size-adjust:100%;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f1f2f4;">
    <tr><td class="email-outer" align="center" style="padding:40px 16px;">
      <!--[if mso]><table role="presentation" width="640" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:640px;background-color:#ffffff;border:1px solid #e2e4e8;border-radius:12px;overflow:hidden;">
        <tr><td class="email-header" style="padding:28px 40px;background-color:#242424;border-radius:11px 11px 0 0;border-bottom:4px solid #f2c541;">
          <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
            <td width="40" style="vertical-align:middle;"><img src="cid:${CIFRA_LOGO_CID}" alt="" width="34" height="39" style="display:block;width:34px;height:39px;border:0;"></td>
            <td style="padding-left:12px;vertical-align:middle;color:#ffffff;font-size:24px;line-height:30px;font-weight:700;letter-spacing:1px;">CIFRA OS</td>
          </tr></table>
        </td></tr>
        <tr><td class="email-content" style="padding:36px 40px;">
          <span style="display:inline-block;padding:7px 10px;background-color:#fff6d9;color:#725500;border-radius:4px;font-size:11px;line-height:16px;font-weight:700;letter-spacing:1px;">NOTIFICAÇÃO DO SISTEMA</span>
          <h1 class="email-title" style="margin:22px 0 26px;font-size:32px;line-height:39px;letter-spacing:-0.5px;color:#242424;">${text(input.titulo)}</h1>
          <p style="margin:0 0 14px;font-size:16px;line-height:26px;">Olá!</p>
          <p style="margin:0 0 24px;font-size:16px;line-height:26px;color:#4b4b4b;">${text(introducao)}</p>
          ${
            orientacao
              ? `<table data-email-orientacao role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom:28px;background-color:#f5f6f7;border-left:3px solid #f2c541;border-radius:4px;">
            <tr><td style="padding:18px 20px;color:#4b4b4b;font-size:14px;line-height:23px;">${text(orientacao)}</td></tr>
          </table>`
              : ""
          }
          <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 32px;"><tr>
            <td align="center" bgcolor="#f2c541" style="background-color:#f2c541;border-radius:6px;mso-padding-alt:16px 24px;">
              <a href="${escapeHtml(appUrl.toString())}" style="display:inline-block;padding:16px 24px;border:1px solid #f2c541;border-radius:6px;font-size:15px;line-height:20px;font-weight:700;color:#242424;text-decoration:none;">${input.cadastroUsuarioId ? "Gerenciar permissões" : "Acessar o CIFRA OS"}</a>
            </td>
          </tr></table>
          <p style="margin:0;padding-top:24px;border-top:1px solid #e7e8eb;font-size:12px;line-height:20px;color:#737373;">Envio automático do CIFRA OS.</p>
        </td></tr>
      </table>
      <!--[if mso]></td></tr></table><![endif]-->
    </td></tr>
  </table>
</body>
</html>`;
}
