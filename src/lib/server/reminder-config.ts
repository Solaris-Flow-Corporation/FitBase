import { isValidEmail } from "../email.ts";

export type SenderConfig = { resendApiKey: string; fromAddress: string };

export type ReminderConfig = {
  resendApiKey: string;
  fromAddress: string;
  appUrl: string;
  unsubscribeSecret: string;
};

const PLACEHOLDER = /SEU-|SEU_|EXEMPLO-AQUI/i;

/** Só o necessário para enviar e-mail (chave do Resend e remetente). Usado também no e-mail de redefinir senha. */
export function getSenderConfig(env: Record<string, string | undefined> = process.env): SenderConfig {
  const missing: string[] = [];
  const need = (name: string) => {
    const v = (env[name] ?? "").trim();
    if (!v || PLACEHOLDER.test(v)) missing.push(name);
    return v;
  };
  const resendApiKey = need("RESEND_API_KEY");
  const fromAddress = need("EMAIL_FROM_ADDRESS").toLowerCase();
  if (missing.length) throw new Error(`Configuração incompleta: ${missing.join(", ")}.`);
  if (!isValidEmail(fromAddress)) throw new Error("EMAIL_FROM_ADDRESS não é um e-mail válido.");
  return { resendApiKey, fromAddress };
}

/**
 * Lê as variáveis de ambiente dos avisos. Falta alguma (ou ainda está o valor de exemplo)? Lança um erro
 * que diz qual, e nada é enviado.
 */
export function getReminderConfig(env: Record<string, string | undefined> = process.env): ReminderConfig {
  const missing: string[] = [];
  const need = (name: string) => {
    const v = (env[name] ?? "").trim();
    if (!v || PLACEHOLDER.test(v)) missing.push(name);
    return v;
  };

  const resendApiKey = need("RESEND_API_KEY");
  const fromAddress = need("EMAIL_FROM_ADDRESS").toLowerCase();
  // No Vercel, se APP_URL não for definida, vale o endereço de produção do projeto.
  const vercelHost = (env.VERCEL_PROJECT_PRODUCTION_URL ?? "").trim();
  const appUrlRaw = (env.APP_URL ?? "").trim() || (vercelHost ? `https://${vercelHost}` : "");
  if (!appUrlRaw || PLACEHOLDER.test(appUrlRaw)) missing.push("APP_URL");
  const appUrl = appUrlRaw.replace(/\/+$/, "");
  const unsubscribeSecret = need("UNSUBSCRIBE_SECRET");

  if (missing.length) throw new Error(`Configuração incompleta: ${missing.join(", ")}.`);
  if (!isValidEmail(fromAddress)) throw new Error("EMAIL_FROM_ADDRESS não é um e-mail válido.");
  if (!/^https:\/\/[^\s/]+/i.test(appUrl)) throw new Error("APP_URL precisa começar com https://.");
  if (unsubscribeSecret.length < 16) throw new Error("UNSUBSCRIBE_SECRET precisa ter pelo menos 16 caracteres.");

  return { resendApiKey, fromAddress, appUrl, unsubscribeSecret };
}

/** Nome da academia como nome do remetente: sem aspas, <>, vírgula, barra invertida nem quebras de linha. */
export function senderName(gymName: string | null | undefined): string {
  const clean = (gymName ?? "")
    .replace(/[\u0000-\u001f\u007f"<>\\,;]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60)
    .trim();
  return clean || "FitBase";
}

export function formatFrom(gymName: string | null | undefined, address: string): string {
  return `"${senderName(gymName)}" <${address}>`;
}
