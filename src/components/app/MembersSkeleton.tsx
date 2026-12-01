import { Sk } from "@/components/app/Sk";

/** Cartões de aluno em esqueleto: avatar, nome, situação e os botões de pagamento, na mesma ordem do cartão real. */
export function MembersSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <ul className="ap-list" aria-busy="true" aria-label="Carregando alunos">
      {Array.from({ length: rows }).map((_, i) => (
        <li key={i} className="ap-skel ap-skel--card" aria-hidden="true">
          <div className="ap-skel-top">
            <Sk w={44} h={44} r="50%" />
            <div className="ap-skel-who">
              <Sk w="62%" h={16} />
              <Sk w="40%" h={12} className="ap-sk--gap" />
            </div>
            <Sk w={64} h={26} r={999} />
          </div>
          <Sk w="55%" h={14} className="ap-sk--gap2" />
          <div className="ap-skel-pay">
            <Sk h={46} r={12} />
            <Sk h={46} r={12} />
          </div>
        </li>
      ))}
    </ul>
  );
}
