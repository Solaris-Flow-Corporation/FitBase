/**
 * Resumo da última visita, guardado só neste navegador para a tela de login.
 * Sem dinheiro de propósito: o login é público e o computador pode ser compartilhado.
 */
export const LAST_SUMMARY_KEY = "fitbase:last-summary";

export type LastSummary = { gym: string; total: number; active: number; at: string };

const isCount = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n) && n >= 0 && n < 1_000_000;

/** Lê o texto guardado; devolve null se estiver ausente ou estragado. */
export function parseLastSummary(raw: string | null): LastSummary | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw);
    if (!v || typeof v !== "object") return null;
    if (!isCount(v.total) || !isCount(v.active) || v.active > v.total) return null;
    if (typeof v.at !== "string" || isNaN(new Date(v.at).getTime())) return null;
    const gym = typeof v.gym === "string" ? v.gym.trim().slice(0, 60) : "";
    return { gym, total: v.total, active: v.active, at: v.at };
  } catch {
    return null;
  }
}

export function saveLastSummary(s: Omit<LastSummary, "at">, now: Date = new Date()): void {
  try {
    const value: LastSummary = { gym: s.gym, total: s.total, active: s.active, at: now.toISOString() };
    window.localStorage.setItem(LAST_SUMMARY_KEY, JSON.stringify(value));
  } catch {
    // navegador privado ou armazenamento bloqueado: segue sem guardar
  }
}

export function loadLastSummary(): LastSummary | null {
  try {
    return parseLastSummary(window.localStorage.getItem(LAST_SUMMARY_KEY));
  } catch {
    return null;
  }
}
