import { NextResponse } from "next/server";
import { getAdminDb } from "@/lib/server/firebase-admin";
import { isSafeId, verifyUnsubscribe } from "@/lib/server/unsubscribe-token";
import { escapeHtml } from "@/lib/reminder-email";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const HEADERS = {
  "Content-Type": "text/html; charset=utf-8",
  "Cache-Control": "no-store",
  "X-Robots-Tag": "noindex",
  "Referrer-Policy": "no-referrer",
};

function page(title: string, body: string, status = 200) {
  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${escapeHtml(title)}</title></head>
<body style="margin:0;background:#f2f7f6;font-family:Inter,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0c2b30;">
<main style="max-width:480px;margin:0 auto;padding:32px 16px;">
<div style="background:#fff;border:1px solid #cfe0de;border-radius:16px;padding:24px 20px;">
<h1 style="margin:0 0 12px;font-size:22px;line-height:1.25;">${escapeHtml(title)}</h1>${body}</div></main></body></html>`;
  return new NextResponse(html, { status, headers: HEADERS });
}

const p = (t: string) => `<p style="margin:0 0 14px;font-size:17px;line-height:1.5;color:#46626a;">${t}</p>`;

function params(req: Request) {
  const q = new URL(req.url).searchParams;
  return { uid: q.get("u"), memberId: q.get("m"), token: q.get("t") };
}

function valid(uid: string | null, memberId: string | null, token: string | null): uid is string {
  const secret = (process.env.UNSUBSCRIBE_SECRET ?? "").trim();
  return !!secret && isSafeId(uid) && isSafeId(memberId) && verifyUnsubscribe(secret, uid, memberId, token);
}

const invalidLink = () => page("Link inválido", p("Este link não funciona mais. Se você não quer receber os avisos, responda o e-mail que recebeu e a academia remove seu endereço."), 400);

/** Abrir o link só mostra a confirmação: programas de e-mail abrem links sozinhos e não podem descadastrar ninguém. */
export async function GET(req: Request) {
  const { uid, memberId, token } = params(req);
  if (!valid(uid, memberId, token)) return invalidLink();

  let gym = "a academia";
  try {
    const snap = await getAdminDb().collection("users").doc(uid).get();
    const name = snap.get("gymName");
    if (typeof name === "string" && name.trim()) gym = name.trim();
  } catch {
    /* sem o nome, a página continua funcionando */
  }

  return page(
    "Parar de receber avisos?",
    p(`Você deixa de receber por e-mail os avisos de vencimento do plano de ${escapeHtml(gym)}.`) +
      `<form method="post" action="${escapeHtml(new URL(req.url).pathname + new URL(req.url).search)}">
<button type="submit" style="display:block;width:100%;padding:14px 16px;border:0;border-radius:12px;background:#8cc63f;color:#16300a;font-size:17px;font-weight:800;font-family:inherit;cursor:pointer;">Parar de receber avisos</button></form>`
  );
}

/** Confirma o descadastro. Serve ao botão da página e ao "um clique" do próprio programa de e-mail (RFC 8058). */
export async function POST(req: Request) {
  const { uid, memberId, token } = params(req);
  if (!valid(uid, memberId, token)) return invalidLink();

  try {
    const ref = getAdminDb().collection("users").doc(uid).collection("members").doc(memberId!);
    const snap = await ref.get();
    if (snap.exists && snap.get("emailOptOut") !== true) {
      await ref.update({ emailOptOut: true, emailOptOutAt: new Date().toISOString() });
    }
  } catch (e) {
    console.error("[descadastro] erro", e);
    return page("Não deu certo", p("Não conseguimos registrar agora. Tente de novo em alguns minutos."), 500);
  }
  return page("Pronto", p("Você não vai mais receber os avisos de vencimento por e-mail. Se mudar de ideia, fale com a academia."));
}
