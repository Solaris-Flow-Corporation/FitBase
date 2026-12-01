import { FieldValue, type DocumentReference, type Firestore } from "firebase-admin/firestore";
import { Resend } from "resend";
import { isValidEmail } from "@/lib/email";
import {
  alreadySent,
  decideReminder,
  expiryQueryWindow,
  markSent,
  type ReminderKind,
  type SkipReason,
} from "@/lib/expiry-reminders";
import { renderReminderEmail } from "@/lib/reminder-email";
import { formatFrom, type ReminderConfig } from "@/lib/server/reminder-config";
import { buildUnsubscribeUrl } from "@/lib/server/unsubscribe-token";

/** O Resend aceita 2 envios por segundo por padrão; 600 ms entre envios fica abaixo disso. */
const SEND_SPACING_MS = 600;
/** Tempo para enviar numa execução (a função do Vercel tem 60 s). O que sobrar sai na execução seguinte do dia. */
export const DEFAULT_TIME_BUDGET_MS = 45_000;

export type JobSummary = {
  dryRun: boolean;
  accounts: number;
  candidates: number;
  sent: number;
  failed: number;
  deferred: number;
  skipped: Partial<Record<SkipReason, number>>;
  /** Sem e-mails nem nomes: só ids e o tipo do aviso. */
  would?: { uid: string; memberId: string; kind: ReminderKind }[];
  failures: { uid: string; memberId: string; kind: ReminderKind; error: string }[];
};

type Item = {
  uid: string;
  memberId: string;
  ref: DocumentReference;
  kind: ReminderKind;
  email: string;
  expiryDate: string;
  expiryDay: string;
  memberName: string;
  plan?: string;
  gymName: string;
  ownerEmail?: string;
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Grava a marca ANTES de enviar: se duas execuções se cruzarem, só uma consegue marcar e enviar. */
async function claim(db: Firestore, item: Item, whenISO: string): Promise<boolean> {
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(item.ref);
    if (!snap.exists) return false;
    const m = snap.data() as any;
    // Conferido de novo dentro da transação: o dono pode ter renovado, trocado o e-mail ou o aluno pode ter se descadastrado.
    if (m.expiryDate !== item.expiryDate || m.emailOptOut === true || m.status === "vencido") return false;
    if ((m.email ?? "").trim().toLowerCase() !== item.email) return false;
    if (alreadySent(m.emailReminders, item.expiryDate, item.kind)) return false;
    tx.update(item.ref, { emailReminders: markSent(m.emailReminders, item.expiryDate, item.kind, whenISO) });
    return true;
  });
}

/** Envio falhou: tira só a nossa marca, para a nova tentativa do dia poder enviar. */
async function release(db: Firestore, item: Item): Promise<void> {
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(item.ref);
    if (!snap.exists) return;
    const state = (snap.data() as any).emailReminders;
    if (state?.forExpiry === item.expiryDate && state[item.kind]) {
      tx.update(item.ref, { [`emailReminders.${item.kind}`]: FieldValue.delete() });
    }
  });
}

async function collect(db: Firestore, now: Date, summary: JobSummary): Promise<Item[]> {
  const { startISO, endISO } = expiryQueryWindow(now);
  const users = await db.collection("users").select("gymName", "email").get();
  summary.accounts = users.size;
  const items: Item[] = [];

  const readAccount = async (uid: string, profile: { gymName?: string; email?: string }) => {
    // Consulta por vencimento dentro da própria conta: usa o índice automático, sem criar índice novo.
    const snap = await db
      .collection("users")
      .doc(uid)
      .collection("members")
      .where("expiryDate", ">=", startISO)
      .where("expiryDate", "<", endISO)
      .get();
    for (const doc of snap.docs) {
      const m = doc.data() as any;
      const d = decideReminder(m, now);
      if (!d.send) {
        // "fora-do-dia" é o normal para a maioria; só entram na conta os motivos que o dono pode querer saber.
        if (d.reason !== "fora-do-dia") summary.skipped[d.reason] = (summary.skipped[d.reason] ?? 0) + 1;
        continue;
      }
      const owner = (profile.email ?? "").trim();
      items.push({
        uid,
        memberId: doc.id,
        ref: doc.ref,
        kind: d.kind,
        email: d.email,
        expiryDate: d.expiryDate,
        expiryDay: d.expiryDay,
        memberName: String(m.name ?? ""),
        plan: typeof m.plan === "string" ? m.plan : undefined,
        gymName: (profile.gymName ?? "").trim() || "FitBase",
        ownerEmail: isValidEmail(owner) ? owner.toLowerCase() : undefined,
      });
    }
  };

  const docs = users.docs;
  for (let i = 0; i < docs.length; i += 5) {
    await Promise.all(docs.slice(i, i + 5).map((u) => readAccount(u.id, u.data() as any)));
  }
  return items;
}

export async function runReminderJob(opts: {
  db: Firestore;
  now?: Date;
  dryRun?: boolean;
  config?: ReminderConfig;
  budgetMs?: number;
}): Promise<JobSummary> {
  const deadline = Date.now() + (opts.budgetMs ?? DEFAULT_TIME_BUDGET_MS);
  const now = opts.now ?? new Date();
  const dryRun = !!opts.dryRun;
  const summary: JobSummary = { dryRun, accounts: 0, candidates: 0, sent: 0, failed: 0, deferred: 0, skipped: {}, failures: [] };

  const items = await collect(opts.db, now, summary);
  summary.candidates = items.length;

  if (dryRun) {
    summary.would = items.map(({ uid, memberId, kind }) => ({ uid, memberId, kind }));
    return summary;
  }
  if (!opts.config) throw new Error("Configuração ausente.");
  const config = opts.config;
  if (items.length === 0) return summary;

  const resend = new Resend(config.resendApiKey);

  for (const item of items) {
    if (Date.now() > deadline) {
      summary.deferred++;
      continue;
    }
    const whenISO = new Date().toISOString();
    let claimed = false;
    try {
      claimed = await claim(opts.db, item, whenISO);
      if (!claimed) {
        summary.skipped["ja-enviado"] = (summary.skipped["ja-enviado"] ?? 0) + 1;
        continue;
      }

      const unsubscribeUrl = buildUnsubscribeUrl(config.appUrl, config.unsubscribeSecret, item.uid, item.memberId);
      const mail = renderReminderEmail({
        kind: item.kind,
        memberName: item.memberName,
        gymName: item.gymName,
        plan: item.plan,
        expiryDay: item.expiryDay,
        ownerEmail: item.ownerEmail,
        unsubscribeUrl,
      });

      let lastError = "";
      let delivered = false;
      for (let attempt = 0; attempt < 3 && !delivered; attempt++) {
        const { error } = await resend.emails.send({
          from: formatFrom(item.gymName, config.fromAddress),
          to: [item.email],
          ...(item.ownerEmail ? { replyTo: item.ownerEmail } : {}),
          subject: mail.subject,
          html: mail.html,
          text: mail.text,
          headers: {
            "List-Unsubscribe": `<${unsubscribeUrl}>`,
            "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
          },
          // Mesma chave na nova tentativa: se o primeiro envio chegou ao Resend, ele não duplica (vale 24 h).
          idempotencyKey: `aviso-vencimento/${item.uid}-${item.memberId}-${item.kind}-${item.expiryDay}`,
        });
        if (!error) {
          delivered = true;
          break;
        }
        lastError = `${error.name ?? "erro"}: ${error.message ?? ""}`.slice(0, 200);
        const limited = (error as any).statusCode === 429 || error.name === "rate_limit_exceeded";
        if (!limited) break;
        await sleep(1500 * (attempt + 1));
      }

      if (!delivered) throw new Error(lastError || "falha desconhecida no Resend");
      summary.sent++;
      await sleep(SEND_SPACING_MS);
    } catch (e: any) {
      summary.failed++;
      summary.failures.push({ uid: item.uid, memberId: item.memberId, kind: item.kind, error: String(e?.message ?? e).slice(0, 200) });
      if (claimed) await release(opts.db, item).catch(() => {});
    }
  }
  return summary;
}
