/**
 * Regras dos avisos de vencimento por e-mail. Só funções puras, sem dependências:
 * o servidor (Cloud Run) roda em UTC, então todo "dia" aqui é calculado no fuso da
 * academia (America/Fortaleza), nunca no fuso da máquina.
 */
import { isValidEmail } from "./email.ts";

export const REMINDER_TZ = "America/Fortaleza";

export type ReminderKind = "d7" | "d3" | "d0";

/** Quantos dias antes do vencimento cada aviso sai. */
export const REMINDER_DAYS: Record<ReminderKind, number> = { d7: 7, d3: 3, d0: 0 };

/** Avisos do arquivamento: a7 = "será arquivado em 7 dias", a0 = "foi arquivado". */
export type ArchiveKind = "a7" | "a0";

/** Qualquer marca de aviso gravada no aluno. */
export type StateKey = ReminderKind | ArchiveKind;

/** Avisos já enviados para um vencimento. Gravado no aluno em `emailReminders`. */
export type ReminderState = { forExpiry?: string; d7?: string; d3?: string; d0?: string; a7?: string; a0?: string };

const formatters = new Map<string, Intl.DateTimeFormat>();

/** Data "aaaa-mm-dd" de um instante, no fuso informado. */
export function localDateKey(date: Date, tz: string = REMINDER_TZ): string {
  let f = formatters.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" });
    formatters.set(tz, f);
  }
  return f.format(date);
}

/** "aaaa-mm-dd" -> número de dias desde 1970 (para subtrair datas de calendário). */
export function dayNumber(key: string): number {
  const [y, m, d] = key.split("-").map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 86400000);
}

/**
 * Dias de calendário entre hoje e o vencimento, no fuso da academia.
 * 0 = vence hoje, 3 = vence daqui a 3 dias, negativo = já venceu. `null` se a data não existe ou é inválida.
 */
export function daysUntilExpiry(expiryDate: string | null | undefined, now: Date, tz: string = REMINDER_TZ): number | null {
  if (!expiryDate) return null;
  const expiry = new Date(expiryDate);
  if (isNaN(expiry.getTime())) return null;
  return dayNumber(localDateKey(expiry, tz)) - dayNumber(localDateKey(now, tz));
}

/** Qual aviso sai para essa distância em dias (7, 3 ou 0). Qualquer outra: nenhum. */
export function kindForDays(days: number | null): ReminderKind | null {
  if (days === null) return null;
  for (const kind of Object.keys(REMINDER_DAYS) as ReminderKind[]) if (REMINDER_DAYS[kind] === days) return kind;
  return null;
}

/**
 * Faixa de `expiryDate` (texto ISO, que ordena como data) a pedir ao Firestore. É larga de propósito
 * (1 dia antes, 9 depois): quem decide é `daysUntilExpiry`, no fuso certo.
 */
export function expiryQueryWindow(now: Date): { startISO: string; endISO: string } {
  const day = 86400000;
  return { startISO: new Date(now.getTime() - day).toISOString(), endISO: new Date(now.getTime() + 9 * day).toISOString() };
}

/** O aviso `kind` já foi enviado para ESTE vencimento? Renovou (vencimento novo)? Então não conta. */
export function alreadySent(state: ReminderState | null | undefined, expiryDate: string, kind: StateKey): boolean {
  return !!state && state.forExpiry === expiryDate && !!state[kind];
}

/** Estado depois de marcar `kind` como enviado. Com vencimento diferente do gravado, recomeça do zero. */
export function markSent(state: ReminderState | null | undefined, expiryDate: string, kind: StateKey, whenISO: string): ReminderState {
  const base: ReminderState = state && state.forExpiry === expiryDate ? { ...state } : { forExpiry: expiryDate };
  base[kind] = whenISO;
  return base;
}

export type SkipReason = "sem-vencimento" | "fora-do-dia" | "vencido-manual" | "descadastrado" | "sem-email" | "email-invalido" | "ja-enviado";

export type MemberForReminder = {
  status?: string;
  expiryDate?: string | null;
  email?: string | null;
  emailOptOut?: boolean;
  emailReminders?: ReminderState | null;
};

export type Decision =
  | { send: true; kind: ReminderKind; days: number; email: string; expiryDate: string; expiryDay: string }
  | { send: false; reason: SkipReason };

/** Decide se este aluno recebe um aviso agora e qual. */
export function decideReminder(member: MemberForReminder, now: Date, tz: string = REMINDER_TZ): Decision {
  const days = daysUntilExpiry(member.expiryDate, now, tz);
  if (days === null) return { send: false, reason: "sem-vencimento" };
  const kind = kindForDays(days);
  if (!kind) return { send: false, reason: "fora-do-dia" };
  // Marcado como vencido (ex.: matriculado sem pagar): é caso de cobrança, não de aviso de plano a vencer.
  if (member.status === "vencido") return { send: false, reason: "vencido-manual" };
  if (member.emailOptOut === true) return { send: false, reason: "descadastrado" };
  const raw = (member.email ?? "").trim();
  if (!raw) return { send: false, reason: "sem-email" };
  if (!isValidEmail(raw)) return { send: false, reason: "email-invalido" };
  const expiryDate = member.expiryDate as string;
  if (alreadySent(member.emailReminders, expiryDate, kind)) return { send: false, reason: "ja-enviado" };
  return { send: true, kind, days, email: raw.toLowerCase(), expiryDate, expiryDay: localDateKey(new Date(expiryDate), tz) };
}

/** "aaaa-mm-dd" + n dias, em dias de calendário (sem depender do fuso da máquina). */
export function addDaysToKey(key: string, n: number): string {
  return new Date((dayNumber(key) + n) * 86400000).toISOString().slice(0, 10);
}
