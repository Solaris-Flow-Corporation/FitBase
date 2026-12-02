/**
 * E-mails do arquivamento: aviso ("será arquivado em 7 dias") e confirmação ("foi arquivado").
 * Mesmo visual e rodapé (com descadastro) dos avisos de vencimento.
 */
import type { ArchiveKind } from "./expiry-reminders.ts";
import { C, FONT, escapeHtml, firstName, formatDay, type RenderedEmail } from "./reminder-email.ts";

export type ArchiveEmailInput = {
  kind: ArchiveKind;
  memberName: string;
  gymName: string;
  /** Dia do vencimento, "aaaa-mm-dd". */
  expiryDay: string;
  /** Só no aviso (a7): dia em que o cadastro será arquivado, "aaaa-mm-dd". */
  archiveDay?: string;
  unsubscribeUrl: string;
  ownerEmail?: string;
};

export function renderArchiveEmail(input: ArchiveEmailInput): RenderedEmail {
  const gym = input.gymName.trim() || "sua academia";
  const first = firstName(input.memberName);
  const hi = first ? `Oi, ${first}!` : "Oi!";
  const expired = formatDay(input.expiryDay);
  const archiveOn = input.archiveDay ? formatDay(input.archiveDay) : "";
  const warn = input.kind === "a7";

  const subject = warn ? `Seu cadastro será arquivado na ${gym}` : `Seu cadastro foi arquivado na ${gym}`;
  const heading = warn ? "Seu cadastro será arquivado" : "Seu cadastro foi arquivado";
  const lead = warn
    ? `Seu plano na ${gym} venceu em ${expired}. Se ele não for renovado, seu cadastro será arquivado no FitBase da ${gym}${archiveOn ? ` no dia ${archiveOn}` : " em 7 dias"}.`
    : `Seu plano na ${gym} está vencido desde ${expired}, por isso seu cadastro foi arquivado no FitBase da ${gym}.`;
  const tail = warn
    ? "Renovando antes dessa data, você continua com tudo como está."
    : "Seu histórico fica guardado. Para voltar a treinar, é só falar com a academia: ao registrar o pagamento, você volta para a lista de alunos.";
  const mailto = input.ownerEmail ? `mailto:${input.ownerEmail}?subject=${encodeURIComponent("Quero voltar a treinar")}` : "";

  const text = [
    `${hi} ${lead}`,
    "",
    tail,
    input.ownerEmail ? "Para renovar, responda este e-mail ou fale com a academia." : "Para renovar, fale com a academia.",
    "",
    `Plano vencido em: ${expired}`,
    warn && archiveOn ? `Arquivamento em: ${archiveOn}` : "",
    "",
    "--",
    `Você recebe este aviso porque a ${gym} cadastrou este e-mail. Para parar de receber: ${input.unsubscribeUrl}`,
    "Enviado pelo FitBase.",
  ]
    .filter((l, i, a) => !(l === "" && a[i - 1] === ""))
    .join("\n");

  const row = (label: string, value: string) =>
    `<tr><td style="padding:6px 0;font-size:14px;color:${C.ink2};">${label}</td><td align="right" style="padding:6px 0;font-size:16px;font-weight:700;color:${C.ink};">${escapeHtml(value)}</td></tr>`;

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
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${C.bg};">${escapeHtml(`${hi} ${heading}.`)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.bg};">
<tr><td align="center" style="padding:20px 12px;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:480px;font-family:${FONT};">
    <tr><td style="padding:0 4px 12px;font-size:15px;font-weight:800;letter-spacing:.2px;color:${C.teal};">
      <span style="color:${C.lime};">&#9679;</span>&nbsp;${escapeHtml(gym)}
    </td></tr>
    <tr><td style="background:${C.card};border:1px solid ${C.line};border-radius:16px;padding:24px 20px;">
      <h1 style="margin:0 0 12px;font-size:24px;line-height:1.25;font-weight:800;color:${C.ink};">${escapeHtml(heading)}</h1>
      <p style="margin:0 0 12px;font-size:17px;line-height:1.5;color:${C.ink};">${escapeHtml(`${hi} ${lead}`)}</p>
      <p style="margin:0 0 20px;font-size:17px;line-height:1.5;color:${C.ink2};">${escapeHtml(tail)}</p>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.tint};border-radius:12px;margin:0 0 20px;">
        <tr><td style="padding:10px 16px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
            ${row("Plano vencido em", expired)}
            ${warn && archiveOn ? row("Arquivamento em", archiveOn) : ""}
          </table>
        </td></tr>
      </table>
      ${
        mailto
          ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" style="border-radius:12px;background:${C.lime};">
        <a href="${escapeHtml(mailto)}" style="display:block;padding:14px 16px;font-size:17px;font-weight:800;color:${C.limeInk};text-decoration:none;border-radius:12px;">Falar com a academia</a>
      </td></tr></table>
      <p style="margin:12px 0 0;font-size:14px;line-height:1.4;color:${C.ink2};text-align:center;">Ou é só responder este e-mail.</p>`
          : `<p style="margin:0;font-size:15px;line-height:1.4;color:${C.ink2};">Para renovar, fale com a academia.</p>`
      }
    </td></tr>
    <tr><td style="padding:16px 4px 0;font-size:13px;line-height:1.5;color:${C.ink2};">
      Você recebe este aviso porque a ${escapeHtml(gym)} cadastrou este e-mail.
      <a href="${escapeHtml(input.unsubscribeUrl)}" style="color:${C.teal};text-decoration:underline;">Parar de receber avisos</a>.
      <br>Enviado pelo FitBase.
    </td></tr>
  </table>
</td></tr>
</table>
</body>
</html>`;

  return { subject, html, text };
}
