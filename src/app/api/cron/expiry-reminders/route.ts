import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { getAdminDb } from "@/lib/server/firebase-admin";
import { getReminderConfig } from "@/lib/server/reminder-config";
import { runReminderJob } from "@/lib/server/reminder-job";
import { runArchiveJob } from "@/lib/server/archive-job";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const sha = (s: string) => createHash("sha256").update(s).digest();

/** Compara o cabeçalho com o segredo sem vazar o tamanho nem o tempo da comparação. */
function authorized(req: Request, secret: string): boolean {
  const header = req.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  return !!token && timingSafeEqual(sha(token), sha(secret));
}

/**
 * Chamada pelo Vercel Cron (GET, com `Authorization: Bearer <CRON_SECRET>` enviado pelo próprio Vercel).
 * POST também funciona, para testes. `?dryRun=1` só lista quem receberia aviso, sem enviar nem marcar nada.
 * Responde 500 se algum envio falhou ou sobrou para depois; o Vercel não repete, mas o vercel.json
 * agenda uma segunda execução no mesmo dia, e as marcas no aluno impedem aviso em dobro.
 */
async function handle(req: Request) {
  const secret = (process.env.CRON_SECRET ?? "").trim();
  if (!secret) return NextResponse.json({ error: "CRON_SECRET não configurado." }, { status: 503 });
  if (!authorized(req, secret)) return NextResponse.json({ error: "Não autorizado." }, { status: 401 });

  const dryRun = new URL(req.url).searchParams.get("dryRun") === "1";
  try {
    const started = Date.now();
    const config = dryRun ? undefined : getReminderConfig();
    const db = getAdminDb();
    const summary = await runReminderJob({ db, dryRun, config, budgetMs: 25_000 });
    // Arquivamento (30 dias de vencido): usa o tempo que sobrou desta execução.
    const arquivamento = await runArchiveJob({ db, dryRun, config, budgetMs: Math.max(5_000, 50_000 - (Date.now() - started)) });
    console.log("[avisos-vencimento]", JSON.stringify({ ...summary, would: undefined, failures: summary.failures.length }));
    console.log("[arquivamento]", JSON.stringify({ ...arquivamento, failures: arquivamento.failures.length }));
    const ok = summary.failed === 0 && summary.deferred === 0 && arquivamento.failed === 0 && arquivamento.deferred === 0;
    return NextResponse.json({ ...summary, arquivamento }, { status: ok ? 200 : 500 });
  } catch (e: any) {
    console.error("[avisos-vencimento] erro", e);
    return NextResponse.json({ error: String(e?.message ?? e).slice(0, 300) }, { status: 500 });
  }
}

export const GET = handle;
export const POST = handle;
