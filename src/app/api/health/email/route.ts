import { NextResponse } from "next/server";
import { getSenderConfig } from "@/lib/server/reminder-config";
import { parseServiceAccount } from "@/lib/server/service-account";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

async function check(fn: () => Promise<string>): Promise<string> {
  try {
    return await fn();
  } catch (e: any) {
    return `ERRO ${String(e?.code ?? e?.errorInfo?.code ?? e?.name ?? "")} ${String(e?.message ?? e).slice(0, 200)}`.trim();
  }
}

/**
 * DIAGNÓSTICO TEMPORÁRIO do envio de e-mails: abra /api/health/email no navegador.
 * Mostra só "tem / não tem" e códigos de erro; nunca valores de segredos. Pode ser apagada depois.
 * Os pacotes são carregados aqui dentro (import dinâmico) para que uma falha ao carregar apareça no resultado
 * em vez de derrubar a página com erro 500.
 */
export async function GET() {
  const env = process.env;
  const has = (name: string) => !!(env[name] ?? "").trim();
  const fromAddress = (env.EMAIL_FROM_ADDRESS ?? "").trim().toLowerCase();
  const fromDomain = fromAddress.includes("@") ? fromAddress.split("@")[1] : "";

  const out = {
    versao: {
      commit: (env.VERCEL_GIT_COMMIT_SHA ?? "").slice(0, 7) || "desconhecido",
      ambiente: env.VERCEL_ENV ?? "desconhecido",
      node: process.version,
    },
    variaveis: {
      RESEND_API_KEY: has("RESEND_API_KEY"),
      EMAIL_FROM_ADDRESS: has("EMAIL_FROM_ADDRESS"),
      CRON_SECRET: has("CRON_SECRET"),
      UNSUBSCRIBE_SECRET: has("UNSUBSCRIBE_SECRET"),
      FIREBASE_SERVICE_ACCOUNT_KEY: has("FIREBASE_SERVICE_ACCOUNT_KEY"),
      APP_URL: has("APP_URL"),
    },
    remetente_dominio: fromDomain || null,
    config_remetente: await check(async () => {
      getSenderConfig();
      return "ok";
    }),
    chave_firebase: await check(async () => {
      const a = parseServiceAccount(env.FIREBASE_SERVICE_ACCOUNT_KEY);
      return a ? `ok (projeto ${a.projectId})` : "AUSENTE";
    }),
    pacote_firebase_admin_app: await check(async () => (await import("firebase-admin/app"), "ok")),
    pacote_firebase_admin_auth: await check(async () => (await import("firebase-admin/auth"), "ok")),
    pacote_firebase_admin_firestore: await check(async () => (await import("firebase-admin/firestore"), "ok")),
    pacote_resend: await check(async () => (await import("resend"), "ok")),
    firestore_leitura: await check(async () => {
      const { getAdminDb } = await import("@/lib/server/firebase-admin");
      await getAdminDb().collection("users").limit(1).get();
      return "ok";
    }),
    firebase_auth: await check(async () => {
      const { getAdminAuth } = await import("@/lib/server/firebase-admin");
      await getAdminAuth().listUsers(1);
      return "ok";
    }),
    resend: await check(async () => {
      const key = (env.RESEND_API_KEY ?? "").trim();
      if (!key) return "AUSENTE";
      const { Resend } = await import("resend");
      const { data, error } = await new Resend(key).domains.list();
      if (error) {
        // Chave só de envio não lista domínios: isso é normal e não impede enviar.
        return `sem permissão para listar domínios (${error.name}): ${error.message}`.slice(0, 200);
      }
      const list: any[] = (data as any)?.data ?? (data as any) ?? [];
      const mine = list.find((d) => d?.name === fromDomain);
      return mine ? `ok, domínio ${fromDomain}: ${mine.status}` : `chave ok, mas o domínio ${fromDomain || "(vazio)"} NÃO está nesta conta do Resend`;
    }),
  };

  return NextResponse.json(out, { headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
}
