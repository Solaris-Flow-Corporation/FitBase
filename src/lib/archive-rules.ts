/**
 * Arquivamento automático: aluno com o plano vencido há 30 dias vai para "Desistentes".
 * Funções puras. Os dias são de calendário, no fuso da academia (America/Fortaleza).
 *
 * Linha do tempo de quem tem e-mail válido e não se descadastrou:
 *   dia 23 após o vencimento -> e-mail "será arquivado em 7 dias" (a7)
 *   7 dias depois do aviso (e a partir do dia 30) -> e-mail "foi arquivado" (a0) e arquivamento
 * Sem e-mail (ou descadastrado): arquiva no dia 30, sem e-mail.
 *
 * Quem já estava vencido há muito tempo quando o recurso entrou no ar também recebe o aviso
 * primeiro e só é arquivado 7 dias depois, para ninguém sumir da lista de surpresa.
 */
import { isValidEmail } from "./email.ts";
import {
  addDaysToKey,
  alreadySent,
  dayNumber,
  daysUntilExpiry,
  localDateKey,
  REMINDER_TZ,
  type ReminderState,
} from "./expiry-reminders.ts";

/** Subcoleção de cada conta (users/{uid}/archivedMembers) onde ficam os desistentes, com o mesmo id do aluno. */
export const ARCHIVE_COLLECTION = "archivedMembers";

export const ARCHIVE_AFTER_DAYS = 30;
export const WARN_DAYS_BEFORE_ARCHIVE = 7;
/** A partir de quantos dias de vencido o aviso de arquivamento sai. */
export const WARN_AFTER_DAYS = ARCHIVE_AFTER_DAYS - WARN_DAYS_BEFORE_ARCHIVE;

export type ArchiveMember = {
  expiryDate?: string | null;
  email?: string | null;
  emailOptOut?: boolean;
  emailReminders?: ReminderState | null;
};

export type ArchiveNotice = { email: string; expiryDate: string; expiryDay: string };

export type ArchiveDecision =
  | { action: "none"; reason: "sem-vencimento" | "cedo" | "aguardando" }
  | { action: "warn"; email: string; expiryDate: string; expiryDay: string; archiveDay: string }
  /** `notify`: manda o e-mail "foi arquivado" antes de arquivar. Nulo se não há e-mail ou já foi enviado. */
  | { action: "archive"; notify: ArchiveNotice | null };

/** Dias de vencido (0 = vence hoje). Nulo sem data válida. */
export function daysOverdue(expiryDate: string | null | undefined, now: Date, tz: string = REMINDER_TZ): number | null {
  const d = daysUntilExpiry(expiryDate, now, tz);
  return d === null ? null : 0 - d; // 0 - d evita o -0 quando vence hoje
}

function warnedDayKey(iso: string | undefined, tz: string): string | null {
  const t = new Date(iso ?? "");
  return isNaN(t.getTime()) ? null : localDateKey(t, tz);
}

export function decideArchive(member: ArchiveMember, now: Date, tz: string = REMINDER_TZ): ArchiveDecision {
  const over = daysOverdue(member.expiryDate, now, tz);
  if (over === null) return { action: "none", reason: "sem-vencimento" };
  if (over < WARN_AFTER_DAYS) return { action: "none", reason: "cedo" };

  const expiryDate = member.expiryDate as string;
  const raw = (member.email ?? "").trim();
  const reachable = member.emailOptOut !== true && isValidEmail(raw);
  const email = reachable ? raw.toLowerCase() : "";
  const expiryDay = localDateKey(new Date(expiryDate), tz);
  const state = member.emailReminders;
  const today = localDateKey(now, tz);

  if (over < ARCHIVE_AFTER_DAYS) {
    if (email && !alreadySent(state, expiryDate, "a7")) {
      return { action: "warn", email, expiryDate, expiryDay, archiveDay: addDaysToKey(today, WARN_DAYS_BEFORE_ARCHIVE) };
    }
    return { action: "none", reason: "aguardando" };
  }

  // 30 dias ou mais.
  if (!email) return { action: "archive", notify: null };
  if (!alreadySent(state, expiryDate, "a7")) {
    return { action: "warn", email, expiryDate, expiryDay, archiveDay: addDaysToKey(today, WARN_DAYS_BEFORE_ARCHIVE) };
  }
  const warnedOn = warnedDayKey(state?.a7, tz);
  if (warnedOn && dayNumber(today) - dayNumber(warnedOn) < WARN_DAYS_BEFORE_ARCHIVE) {
    return { action: "none", reason: "aguardando" };
  }
  const notify = alreadySent(state, expiryDate, "a0") ? null : { email, expiryDate, expiryDay };
  return { action: "archive", notify };
}

/** Janela larga para a consulta ao Firestore (vencimentos anteriores a este instante); quem decide é `decideArchive`. */
export function archiveQueryCutoffISO(now: Date): string {
  return new Date(now.getTime() - (WARN_AFTER_DAYS - 1) * 86400000).toISOString();
}

/** Campos do cadastro que só existem enquanto o aluno está arquivado. */
export const ARCHIVE_ONLY_FIELDS = ["archivedAt", "archivedFromExpiry", "emailReminders"] as const;
