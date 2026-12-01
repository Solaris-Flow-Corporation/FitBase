"use client";

import { useInView, usePrefersReducedMotion } from "@/components/landing/useInView";
import { useCountUp } from "@/components/landing/MonthSummary";
import type { Recurring } from "@/lib/recurring-revenue";

const brl = (n: number) => `R$ ${Math.round(n).toLocaleString("pt-BR")}`;

/** ARR e as métricas que o explicam: MRR, alunos em dia, dinheiro em risco e retenção. */
export function RecurringRevenue({ data, needsFee = false }: { data: Recurring; needsFee?: boolean }) {
  const { ref, inView } = useInView<HTMLDivElement>(0.3);
  const reduced = usePrefersReducedMotion();
  const arr = useCountUp(Math.round(data.arr), inView, reduced);

  return (
    <div className="ap-arr" ref={ref}>
      <div className="ap-arr-main">
        <span className="lp-month-label">ARR, receita anual recorrente</span>
        <strong className="ap-arr-total">{brl(arr)}</strong>
        <small>
          {needsFee
            ? "Defina o valor da mensalidade abaixo para calcular."
            : "Quanto as mensalidades de quem está em dia rendem em 12 meses."}
        </small>
      </div>

      <dl className="ap-arr-tiles">
        <div>
          <dt>MRR</dt>
          <dd>{brl(data.mrr)}</dd>
          <small>por mês</small>
        </div>
        <div>
          <dt>Alunos em dia</dt>
          <dd>{data.active}</dd>
          <small>geram a receita</small>
        </div>
        <div className={data.atRisk > 0 ? "is-risk" : undefined}>
          <dt>Em risco</dt>
          <dd>{brl(data.atRisk)}</dd>
          <small>
            {data.overdue} {data.overdue === 1 ? "vencido" : "vencidos"}, por mês
          </small>
        </div>
        <div>
          <dt>Retenção</dt>
          <dd>{data.retention === null ? "—" : `${data.retention}%`}</dd>
          <small>dos alunos em dia</small>
        </div>
      </dl>
    </div>
  );
}
