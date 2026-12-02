import { getEffectiveStatus, getPlanMonths } from "@/lib/member-utils";

export type RecurringMember = { id: string; status?: string; expiryDate?: string | null; plan?: string; lastPaymentAmount?: number | string };
export type RecurringPayment = { memberId?: string; status?: string; amount?: number | string; paidAt?: string; dueDate?: string };

export type Recurring = {
  /** Receita mensal recorrente: o que os alunos em dia rendem por mês. */
  mrr: number;
  /** MRR x 12: a receita anual recorrente. */
  arr: number;
  active: number;
  overdue: number;
  /** MRR dos alunos vencidos: o que volta ao caixa se eles renovarem. */
  atRisk: number;
  /** Alunos em dia sobre o total, de 0 a 100. Nulo sem alunos. */
  retention: number | null;
};

const num = (v: unknown) => {
  const n = typeof v === "number" ? v : parseFloat(String(v ?? ""));
  return Number.isFinite(n) ? n : 0;
};

const when = (p: RecurringPayment) => {
  const t = new Date(p.paidAt || p.dueDate || "").getTime();
  return Number.isFinite(t) ? t : 0;
};

/**
 * Valor mensal de cada aluno: o último pagamento dele dividido pelos meses do plano
 * (um trimestral de R$ 300 vale R$ 100 por mês). Sem pagamento, usa a mensalidade.
 */
export function computeRecurring(
  members: RecurringMember[] | null | undefined,
  payments: RecurringPayment[] | null | undefined,
  monthlyFee: number,
  now: Date = new Date()
): Recurring {
  const last = new Map<string, RecurringPayment>();
  for (const p of payments ?? []) {
    if (p.status !== "pago" || !p.memberId || num(p.amount) <= 0) continue;
    const cur = last.get(p.memberId);
    if (!cur || when(p) > when(cur)) last.set(p.memberId, p);
  }

  let mrr = 0;
  let atRisk = 0;
  let active = 0;
  let overdue = 0;
  for (const m of members ?? []) {
    // O valor do último pagamento fica guardado no aluno; sem ele, vale o último pagamento lido, e por fim a mensalidade.
    const paid = num(m.lastPaymentAmount) > 0 ? num(m.lastPaymentAmount) : last.has(m.id) ? num(last.get(m.id)!.amount) : 0;
    const monthly = paid > 0 ? paid / getPlanMonths(m.plan) : num(monthlyFee);
    if (getEffectiveStatus(m, now) === "ativo") {
      active++;
      mrr += monthly;
    } else {
      overdue++;
      atRisk += monthly;
    }
  }
  const round = (n: number) => Math.round(n * 100) / 100;
  const total = active + overdue;
  return {
    mrr: round(mrr),
    arr: round(mrr * 12),
    active,
    overdue,
    atRisk: round(atRisk),
    retention: total > 0 ? Math.round((active / total) * 100) : null,
  };
}
