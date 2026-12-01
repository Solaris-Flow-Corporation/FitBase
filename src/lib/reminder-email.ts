/**
 * Texto e HTML do aviso de vencimento. HTML simples, com estilos inline (e-mail não aceita CSS externo),
 * uma coluna de até 480px que se ajusta ao celular, nas cores do FitBase.
 */
import type { ReminderKind } from "./expiry-reminders.ts";

export type ReminderEmailInput = {
  kind: ReminderKind;
  memberName: string;
  gymName: string;
  /** Plano do aluno: mensal, trimestral ou anual. */
  plan?: string;
  /** Dia do vencimento, "aaaa-mm-dd", já no fuso da academia. */
  expiryDay: string;
  /** Link de descadastro (assinado). */
  unsubscribeUrl: string;
  /** E-mail do dono, para o botão "Falar com a academia". Sem ele, o botão some. */
  ownerEmail?: string;
};

export type RenderedEmail = { subject: string; html: string; text: string };

// Cores do app (landing.css).
export const C = { bg: "#f2f7f6", card: "#ffffff", ink: "#0c2b30", ink2: "#46626a", line: "#cfe0de", teal: "#0e7c86", lime: "#8cc63f", limeInk: "#16300a", tint: "#e3f0ee" };
export const FONT = "Inter, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

export function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

/** "2026-12-08" -> "08/12/2026" */
export function formatDay(day: string): string {
  const [y, m, d] = day.split("-");
  return `${d}/${m}/${y}`;
}

export function firstName(name: string): string {
  return (name || "").trim().split(/\s+/)[0] || "";
}

const PLAN_LABEL: Record<string, string> = { mensal: "mensal", trimestral: "trimestral", anual: "anual" };

const COPY: Record<ReminderKind, { subject: string; lead: (when: string) => string; tail: string }> = {
  d7: {
    subject: "Seu plano vence em 7 dias",
    lead: (when) => `vence em 7 dias, no dia ${when}`,
    tail: "Renovando antes, você não fica sem treinar.",
  },
  d3: {
    subject: "Seu plano vence em 3 dias",
    lead: (when) => `vence em 3 dias, no dia ${when}`,
    tail: "Já dá para renovar e garantir seus treinos sem pausa.",
  },
  d0: {
    subject: "Seu plano vence hoje",
    lead: (when) => `vence hoje, dia ${when}`,
    tail: "Renove hoje para continuar treinando sem pausa.",
  },
};

export function renderReminderEmail(input: ReminderEmailInput): RenderedEmail {
  const copy = COPY[input.kind];
  const when = formatDay(input.expiryDay);
  const first = firstName(input.memberName);
  const hi = first ? `Oi, ${first}!` : "Oi!";
  const gym = input.gymName.trim() || "sua academia";
  const planWord = PLAN_LABEL[input.plan ?? ""];
  const planText = planWord ? `seu plano ${planWord}` : "seu plano";
  const sentence = `${planText} na ${gym} ${copy.lead(when)}.`;
  const mailto = input.ownerEmail ? `mailto:${input.ownerEmail}?subject=${encodeURIComponent("Quero renovar meu plano")}` : "";

  const text = [
    `${hi} ${sentence[0].toUpperCase()}${sentence.slice(1)}`,
    "",
    copy.tail,
    input.ownerEmail ? `Para renovar, responda este e-mail ou fale com a academia.` : `Para renovar, fale com a academia.`,
    "",
    `Vencimento: ${when}`,
    planWord ? `Plano: ${planWord[0].toUpperCase()}${planWord.slice(1)}` : "",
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
<title>${escapeHtml(copy.subject)}</title>
</head>
<body style="margin:0;padding:0;background:${C.bg};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${C.bg};">${escapeHtml(`${hi} ${copy.subject.toLowerCase()}: ${when}.`)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.bg};">
<tr><td align="center" style="padding:20px 12px;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:480px;font-family:${FONT};">
    <tr><td style="padding:0 4px 12px;font-size:15px;font-weight:800;letter-spacing:.2px;color:${C.teal};">
      <span style="color:${C.lime};">&#9679;</span>&nbsp;${escapeHtml(gym)}
    </td></tr>
    <tr><td style="background:${C.card};border:1px solid ${C.line};border-radius:16px;padding:24px 20px;">
      <h1 style="margin:0 0 12px;font-size:24px;line-height:1.25;font-weight:800;color:${C.ink};">${escapeHtml(copy.subject)}</h1>
      <p style="margin:0 0 12px;font-size:17px;line-height:1.5;color:${C.ink};">${escapeHtml(hi)} ${escapeHtml(sentence[0].toUpperCase() + sentence.slice(1))}</p>
      <p style="margin:0 0 20px;font-size:17px;line-height:1.5;color:${C.ink2};">${escapeHtml(copy.tail)}</p>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.tint};border-radius:12px;margin:0 0 20px;">
        <tr><td style="padding:10px 16px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
            ${row("Vencimento", when)}
            ${planWord ? row("Plano", planWord[0].toUpperCase() + planWord.slice(1)) : ""}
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

  return { subject: copy.subject, html, text };
}
