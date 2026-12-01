import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { Resend } from "resend";
import { isValidEmail, normalizeEmail } from "@/lib/email";
import { renderPasswordResetEmail } from "@/lib/password-reset-email";
import { allowHit } from "@/lib/rate-limit";
import { getAdminAuth, getAdminDb } from "@/lib/server/firebase-admin";
import { formatFrom, getSenderConfig } from "@/lib/server/reminder-config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const WINDOW_MS = 60 * 60 * 1000;
const LIMIT_PER_EMAIL = 3;
const LIMIT_PER_IP = 10;
/** Tempo mínimo de resposta: conta existente e inexistente demoram igual, para não revelar quem tem conta. */
const MIN_RESPONSE_MS = 1200;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const sha = (s: string) => createHash("sha256").update(s).digest("hex");

/** Conta o pedido na coleção `passwordResets` (só o servidor acessa; as regras do Firestore bloqueiam o app). */
async function hit(key: string, limit: number): Promise<boolean> {
  const db = getAdminDb();
  const ref = db.collection("passwordResets").doc(key);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const r = allowHit(snap.get("times"), Date.now(), limit, WINDOW_MS);
    if (r.allowed) tx.set(ref, { times: r.times, updatedAt: new Date().toISOString() });
    return r.allowed;
  });
}

function clientIp(req: Request): string {
  return (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "desconhecido";
}

function errorCode(e: any): string {
  return String(e?.code ?? e?.errorInfo?.code ?? "");
}

/**
 * "Esqueci a senha": o servidor gera o link do Firebase e envia pelo Resend, com o domínio do FitBase.
 * Sempre responde 200 para e-mail bem escrito, exista a conta ou não.
 */
export async function POST(req: Request) {
  const started = Date.now();
  // Um resultado por pedido no log do Vercel, sem e-mail nem dados de ninguém.
  const finish = async (body: object, status: number, outcome: string) => {
    console.log("[redefinir-senha]", outcome);
    const wait = MIN_RESPONSE_MS - (Date.now() - started);
    if (wait > 0) await sleep(wait);
    return NextResponse.json(body, { status });
  };

  let email = "";
  try {
    email = normalizeEmail((await req.json())?.email);
  } catch {
    /* corpo inválido cai na checagem abaixo */
  }
  if (!isValidEmail(email)) {
    console.log("[redefinir-senha] e-mail inválido");
    return NextResponse.json({ error: "invalid-email" }, { status: 400 });
  }

  try {
    const config = getSenderConfig();

    // O limite conta antes de qualquer envio: serve contra quem tenta encher a caixa de alguém.
    const okEmail = await hit(`e-${sha(email)}`, LIMIT_PER_EMAIL);
    const okIp = await hit(`i-${sha(clientIp(req))}`, LIMIT_PER_IP);
    if (!okEmail || !okIp) return await finish({ error: "too-many-requests" }, 429, "barrado pelo limite de pedidos");

    let link: string;
    try {
      link = await getAdminAuth().generatePasswordResetLink(email);
    } catch (e) {
      if (errorCode(e) === "auth/user-not-found") return await finish({ ok: true }, 200, "sem conta com esse e-mail: nada enviado");
      throw e;
    }
    const url = new URL(link);
    url.searchParams.set("lang", "pt-BR");

    const mail = renderPasswordResetEmail({ resetUrl: url.toString() });
    const { error } = await new Resend(config.resendApiKey).emails.send({
      from: formatFrom("FitBase", config.fromAddress),
      to: [email],
      subject: mail.subject,
      html: mail.html,
      text: mail.text,
    });
    if (error) throw new Error(`Resend: ${error.name ?? "erro"} ${error.message ?? ""}`.slice(0, 200));

    return await finish({ ok: true }, 200, "e-mail enviado pelo Resend");
  } catch (e: any) {
    console.error("[redefinir-senha] erro", errorCode(e), String(e?.message ?? e).slice(0, 200));
    return await finish({ error: "server-error" }, 500, "falhou (veja o erro acima)");
  }
}
