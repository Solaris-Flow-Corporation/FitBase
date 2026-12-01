import { C, FONT, escapeHtml, type RenderedEmail } from "./reminder-email.ts";

/** E-mail de "Esqueci a senha", no mesmo visual dos avisos. O link é o gerado pelo Firebase (vale cerca de 1 hora). */
export function renderPasswordResetEmail(input: { resetUrl: string }): RenderedEmail {
  const subject = "Crie uma nova senha no FitBase";
  const url = escapeHtml(input.resetUrl);

  const text = [
    "Oi!",
    "",
    "Recebemos um pedido para criar uma nova senha da sua conta no FitBase. Abra o link abaixo para escolher a nova senha (ele vale por cerca de 1 hora):",
    "",
    input.resetUrl,
    "",
    "Se você não pediu, é só ignorar este e-mail: sua senha continua a mesma.",
    "",
    "--",
    "Enviado pelo FitBase.",
  ].join("\n");

  const html = `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background:${C.bg};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${C.bg};">Use o link para escolher uma nova senha. Ele vale por cerca de 1 hora.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.bg};">
<tr><td align="center" style="padding:20px 12px;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:480px;font-family:${FONT};">
    <tr><td style="padding:0 4px 12px;font-size:15px;font-weight:800;letter-spacing:.2px;color:${C.teal};">
      <span style="color:${C.lime};">&#9679;</span>&nbsp;FitBase
    </td></tr>
    <tr><td style="background:${C.card};border:1px solid ${C.line};border-radius:16px;padding:24px 20px;">
      <h1 style="margin:0 0 12px;font-size:24px;line-height:1.25;font-weight:800;color:${C.ink};">Crie uma nova senha</h1>
      <p style="margin:0 0 20px;font-size:17px;line-height:1.5;color:${C.ink};">Recebemos um pedido para criar uma nova senha da sua conta no FitBase. O link vale por cerca de 1 hora.</p>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" style="border-radius:12px;background:${C.lime};">
        <a href="${url}" style="display:block;padding:14px 16px;font-size:17px;font-weight:800;color:${C.limeInk};text-decoration:none;border-radius:12px;">Criar nova senha</a>
      </td></tr></table>
      <p style="margin:16px 0 0;font-size:14px;line-height:1.5;color:${C.ink2};">Se o botão não abrir, copie e cole este endereço no navegador:<br><span style="word-break:break-all;">${url}</span></p>
    </td></tr>
    <tr><td style="padding:16px 4px 0;font-size:13px;line-height:1.5;color:${C.ink2};">
      Se você não pediu, é só ignorar este e-mail: sua senha continua a mesma.<br>Enviado pelo FitBase.
    </td></tr>
  </table>
</td></tr>
</table>
</body>
</html>`;

  return { subject, html, text };
}
