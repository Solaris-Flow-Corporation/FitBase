/**
 * E-mail do aluno (opcional). Funções puras, sem dependências, usadas no
 * cadastro, na importação de planilha e na rotina de avisos do servidor.
 */

const EMAIL_RE = /^[^\s@,;<>()"]+@[^\s@,;<>()"]+\.[^\s@,;<>()"]{2,}$/;

export const MAX_EMAIL_LENGTH = 254;

/** Tira espaços e deixa em minúsculas. */
export function normalizeEmail(raw: string | null | undefined): string {
  return (raw ?? "").trim().toLowerCase();
}

export function isValidEmail(raw: string | null | undefined): boolean {
  const e = normalizeEmail(raw);
  return e.length > 0 && e.length <= MAX_EMAIL_LENGTH && EMAIL_RE.test(e);
}

/** E-mail normalizado se for válido; senão "". */
export function cleanEmail(raw: string | null | undefined): string {
  const e = normalizeEmail(raw);
  return isValidEmail(e) ? e : "";
}

const EMAIL_IN_TEXT = /[^\s@,;<>()"]+@[^\s@,;<>()"]+\.[^\s@,;<>()"]{2,}/;

/**
 * Separa um e-mail de um texto livre (linha de caderno digitada na planilha).
 * `rest` é o texto sem o e-mail, para o telefone e a data não se confundirem com ele.
 */
export function extractEmailFromText(text: string): { email: string; rest: string } {
  const m = EMAIL_IN_TEXT.exec(text);
  if (!m) return { email: "", rest: text };
  return { email: cleanEmail(m[0]), rest: text.replace(m[0], " ") };
}
