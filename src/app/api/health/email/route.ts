import { NextResponse } from "next/server";
import { Resend } from "resend";
import { getAdminAuth, getAdminDb } from "@/lib/server/firebase-admin";
import { getSenderConfig } from "@/lib/server/reminder-config";
import { parseServiceAccount } from "@/lib/server/service-account";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

type Check = string;

async function check(fn: () => Promise<string>): Promise<Check> {
  try {
    return await fn();
  } catch (e: any) {
    return `ERRO ${String(e?.code ?? e?.errorInfo?.code ?? e?.name ?? "")} ${String(e?.message ?? e).slice(0, 160)}`.trim();
  }
}

/**
 * DIAGNÓSTICO TEMPORÁRIO do envio de e-mails: abra /api/health/email no navegador.
 * Mostra só "tem / não tem" e códigos de erro; nunca valores de segredos. Pode ser apagada depois.
 */
export async function GET() {
  const env = process.env;
  const has = (name: string) => !!(env[name] ?? "").trim();
  const fromAddress = (env.EMAIL_FROM_ADDRESS ?? "").trim().toLowerCase();
  const fromDomain = fromAddress.includes("@") ? fromAddress.split("@")[1] : "";

  const out = {
    versao: { commit: (env.VERCEL_GIT_COMMIT_SHA ?? "").slice(0, 7) || "desconhecido", ambiente: env.VERCEL_ENV ?? "desconhecido" },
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
    firestore_leitura: await check(async () => {
      await getAdminDb().collection("users").limit(1).get();
      return "ok";
    }),
    firebase_auth: await check(async () => {
      await getAdminAuth().listUsers(1);
      return "ok";
    }),
    resend: await check(async () => {
      const key = (env.RESEND_API_KEY ?? "").trim();
      if (!key) return "AUSENTE";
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
