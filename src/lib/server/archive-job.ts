import { FieldValue, type DocumentReference, type Firestore } from "firebase-admin/firestore";
import { Resend } from "resend";
import { isValidEmail } from "@/lib/email";
import { ARCHIVE_COLLECTION, archiveQueryCutoffISO, decideArchive } from "@/lib/archive-rules";
import { renderArchiveEmail } from "@/lib/archive-email";
import { alreadySent, markSent, type ArchiveKind } from "@/lib/expiry-reminders";
import { formatFrom, type ReminderConfig } from "@/lib/server/reminder-config";
import { buildUnsubscribeUrl } from "@/lib/server/unsubscribe-token";

/** O Resend aceita 2 envios por segundo por padrão; 600 ms entre envios fica abaixo disso. */
const SEND_SPACING_MS = 600;

export type ArchiveSummary = {
  dryRun: boolean;
  accounts: number;
  candidates: number;
  warned: number;
  archived: number;
  notified: number;
  failed: number;
  deferred: number;
  /** Só no dryRun, sem nomes nem e-mails: o que seria feito. */
  wouldWarn?: number;
  wouldArchive?: number;
  failures: { uid: string; memberId: string; step: string; error: string }[];
};

type Item = {
  uid: string;
  memberId: string;
  ref: DocumentReference;
  gymName: string;
  ownerEmail?: string;
  memberName: string;
  /** Vencimento lido na consulta; as transações conferem se ainda é o mesmo. */
  expiryDate: string;
  decision: ReturnType<typeof decideArchive>;
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Grava a marca ANTES de enviar: se duas execuções se cruzarem, só uma consegue marcar e enviar. */
async function claim(db: Firestore, ref: DocumentReference, expiryDate: string, email: string, kind: ArchiveKind, whenISO: string): Promise<boolean> {
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) return false;
    const m = snap.data() as any;
    // Conferido de novo: o dono pode ter registrado pagamento, trocado o e-mail ou o aluno pode ter se descadastrado.
    if (m.expiryDate !== expiryDate || m.emailOptOut === true) return false;
    if ((m.email ?? "").trim().toLowerCase() !== email) return false;
    if (alreadySent(m.emailReminders, expiryDate, kind)) return false;
    tx.update(ref, { emailReminders: markSent(m.emailReminders, expiryDate, kind, whenISO) });
    return true;
  });
}

/** Envio falhou: tira só a nossa marca, para a próxima execução tentar de novo. */
async function release(db: Firestore, ref: DocumentReference, expiryDate: string, kind: ArchiveKind): Promise<void> {
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) return;
    const st = (snap.data() as any).emailReminders;
    if (st?.forExpiry === expiryDate && st[kind]) tx.update(ref, { [`emailReminders.${kind}`]: FieldValue.delete() });
  });
}

async function send(resend: Resend, config: ReminderConfig, item: Item, kind: ArchiveKind, to: string, expiryDay: string, archiveDay?: string) {
  const unsubscribeUrl = buildUnsubscribeUrl(config.appUrl, config.unsubscribeSecret, item.uid, item.memberId);
  const mail = renderArchiveEmail({
    kind,
    memberName: item.memberName,
    gymName: item.gymName,
    expiryDay,
    archiveDay,
    ownerEmail: item.ownerEmail,
    unsubscribeUrl,
  });
  let lastError = "";
  for (let attempt = 0; attempt < 3; attempt++) {
    const { error } = await resend.emails.send({
      from: formatFrom(item.gymName, config.fromAddress),
      to: [to],
      ...(item.ownerEmail ? { replyTo: item.ownerEmail } : {}),
      subject: mail.subject,
      html: mail.html,
      text: mail.text,
      headers: { "List-Unsubscribe": `<${unsubscribeUrl}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
      // Mesma chave na nova tentativa: se o primeiro envio chegou ao Resend, ele não duplica (vale 24 h).
      idempotencyKey: `arquivo/${item.uid}-${item.memberId}-${kind}-${expiryDay}`,
    });
    if (!error) return;
    lastError = `${error.name ?? "erro"}: ${error.message ?? ""}`.slice(0, 200);
    const limited = (error as any).statusCode === 429 || error.name === "rate_limit_exceeded";
    if (!limited) break;
    await sleep(1500 * (attempt + 1));
  }
  throw new Error(lastError || "falha desconhecida no Resend");
}

/** Move o aluno para `archivedMembers` (mesmo id) e apaga da lista principal, tudo na mesma transação. */
async function archive(db: Firestore, item: Item, expiryDate: string, whenISO: string): Promise<boolean> {
  const target = item.ref.parent.parent!.collection(ARCHIVE_COLLECTION).doc(item.memberId);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(item.ref);
    if (!snap.exists) return false;
    const m = snap.data() as any;
    // Renovou nesse meio tempo? Então o vencimento mudou e ele continua na lista.
    if (m.expiryDate !== expiryDate) return false;
    tx.set(target, { ...m, archivedAt: whenISO, archivedFromExpiry: expiryDate });
    tx.delete(item.ref);
    return true;
  });
}

export async function runArchiveJob(opts: {
  db: Firestore;
  now?: Date;
  dryRun?: boolean;
  config?: ReminderConfig;
  budgetMs?: number;
}): Promise<ArchiveSummary> {
  const now = opts.now ?? new Date();
  const deadline = Date.now() + (opts.budgetMs ?? 30_000);
  const summary: ArchiveSummary = { dryRun: !!opts.dryRun, accounts: 0, candidates: 0, warned: 0, archived: 0, notified: 0, failed: 0, deferred: 0, failures: [] };

  const cutoff = archiveQueryCutoffISO(now);
  const users = await opts.db.collection("users").select("gymName", "email").get();
  summary.accounts = users.size;
  const items: Item[] = [];

  const readAccount = async (uid: string, profile: { gymName?: string; email?: string }) => {
    // Só vencimentos antigos, em uma consulta de um campo (sem índice novo). Quem já foi arquivado não está mais aqui.
    const snap = await opts.db.collection("users").doc(uid).collection("members").where("expiryDate", "<", cutoff).get();
    const owner = (profile.email ?? "").trim();
    for (const doc of snap.docs) {
      const m = doc.data() as any;
      const decision = decideArchive(m, now);
      if (decision.action === "none") continue;
      items.push({
        uid,
        memberId: doc.id,
        ref: doc.ref,
        gymName: (profile.gymName ?? "").trim() || "FitBase",
        ownerEmail: isValidEmail(owner) ? owner.toLowerCase() : undefined,
        memberName: String(m.name ?? ""),
        expiryDate: String(m.expiryDate),
        decision,
      });
    }
  };
  const docs = users.docs;
  for (let i = 0; i < docs.length; i += 5) {
    await Promise.all(docs.slice(i, i + 5).map((u) => readAccount(u.id, u.data() as any)));
  }
  summary.candidates = items.length;

  if (summary.dryRun) {
    summary.wouldWarn = items.filter((i) => i.decision.action === "warn").length;
    summary.wouldArchive = items.filter((i) => i.decision.action === "archive").length;
    return summary;
  }
  if (!opts.config) throw new Error("Configuração ausente.");
  if (items.length === 0) return summary;
  const config = opts.config;
  const resend = new Resend(config.resendApiKey);

  for (const item of items) {
    if (Date.now() > deadline) {
      summary.deferred++;
      continue;
    }
    const d = item.decision;
    const whenISO = new Date().toISOString();
    let claimed: ArchiveKind | null = null;
    let claimedExpiry = "";
    let step = "";
    try {
      if (d.action === "warn") {
        step = "aviso";
        claimedExpiry = d.expiryDate;
        claimed = (await claim(opts.db, item.ref, d.expiryDate, d.email, "a7", whenISO)) ? "a7" : null;
        if (!claimed) continue;
        await send(resend, config, item, "a7", d.email, d.expiryDay, d.archiveDay);
        summary.warned++;
        claimed = null;
        await sleep(SEND_SPACING_MS);
      } else if (d.action === "archive") {
        if (d.notify) {
          step = "e-mail de arquivado";
          claimedExpiry = d.notify.expiryDate;
          claimed = (await claim(opts.db, item.ref, d.notify.expiryDate, d.notify.email, "a0", whenISO)) ? "a0" : null;
          if (claimed) {
            await send(resend, config, item, "a0", d.notify.email, d.notify.expiryDay);
            summary.notified++;
            claimed = null;
            await sleep(SEND_SPACING_MS);
          }
        }
        step = "arquivar";
        if (await archive(opts.db, item, item.expiryDate, whenISO)) summary.archived++;
      }
    } catch (e: any) {
      summary.failed++;
      summary.failures.push({ uid: item.uid, memberId: item.memberId, step, error: String(e?.message ?? e).slice(0, 200) });
      if (claimed) await release(opts.db, item.ref, claimedExpiry, claimed).catch(() => {});
    }
  }
  return summary;
}
