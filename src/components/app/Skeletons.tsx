import { Sk } from "@/components/app/Sk";
import { AppHeader } from "@/components/app/AppHeader";
import { MembersSkeleton } from "@/components/app/MembersSkeleton";
import "@/components/landing/landing.css";
import "@/components/app/app.css";

function Busy({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <main className="ap-main" aria-busy="true">
      <span className="ap-sr-only" role="status">
        {label}
      </span>
      {children}
    </main>
  );
}

/** Alunos: o cabeçalho real, o título e a lista em formato de cartão. */
export function MembersPageSkeleton() {
  return (
    <div className="lp">
      <AppHeader active="members" />
      <Busy label="Carregando seus alunos">
        <div className="ap-head">
          <div>
            <h1 className="ap-title">Alunos</h1>
            <Sk w={140} h={16} className="ap-sk--line" />
          </div>
          <div className="ap-head-actions">
            <Sk w={140} r={14} className="ap-sk-btn" />
            <Sk w={130} r={14} className="ap-sk-btn" />
          </div>
        </div>
        <div className="ap-toolbar">
          <Sk w={290} h={46} r={12} />
          <Sk w={260} h={46} r={12} className="ap-sk--grow" />
        </div>
        <MembersSkeleton />
      </Busy>
    </div>
  );
}

/** Painel: mesma estrutura da página real, para nada pular de lugar quando os números chegam. */
export function DashboardPageSkeleton() {
  return (
    <div className="lp">
      <AppHeader active="dashboard" />
      <Busy label="Carregando o painel">
        <div className="ap-head">
          <div>
            <h1 className="ap-title">Painel</h1>
            <Sk w={190} h={16} className="ap-sk--line" />
          </div>
          <Sk w={135} r={14} className="ap-sk-btn" />
        </div>

        <section className="lp-card ap-dash-month" aria-hidden="true">
          <div className="ap-sk-month">
            <div>
              <Sk w={170} h={14} />
              <Sk w={230} h={46} r={12} className="ap-sk--gap" />
            </div>
            <div className="ap-sk-chips">
              <Sk w={84} h={28} r={999} />
              <Sk w={92} h={28} r={999} />
            </div>
          </div>
          <div className="ap-sk-bars">
            {[48, 72, 64, 92].map((h, i) => (
              <div key={i}>
                <Sk h={`${h}%`} r={12} className="ap-sk--bar" />
                <Sk w={64} h={12} />
              </div>
            ))}
          </div>
        </section>

        <section className="lp-card ap-dash-arr" aria-hidden="true">
          <div className="ap-arr">
            <div className="ap-arr-main">
              <Sk w={200} h={14} />
              <Sk w={250} h={50} r={12} className="ap-sk--gap" />
              <Sk w={280} h={14} className="ap-sk--gap" />
            </div>
            <div className="ap-arr-tiles">
              {[0, 1, 2, 3].map((i) => (
                <div key={i}>
                  <Sk w={70} h={12} />
                  <Sk w={100} h={28} r={8} className="ap-sk--gap" />
                  <Sk w={90} h={12} className="ap-sk--gap" />
                </div>
              ))}
            </div>
          </div>
        </section>

        <div className="ap-dash-grid" aria-hidden="true">
          <section className="lp-card">
            <Sk w={170} h={20} />
            <Sk w="90%" h={14} className="ap-sk--gap" />
            <Sk h={50} r={12} className="ap-sk--gap2" />
            <Sk h={52} r={14} className="ap-sk--gap2" />
          </section>
          <section className="lp-card">
            <Sk w={170} h={20} />
            {[0, 1, 2, 3].map((i) => (
              <div className="ap-sk-pay" key={i}>
                <Sk w={38} h={38} r="50%" />
                <div>
                  <Sk w="60%" h={14} />
                  <Sk w="35%" h={12} className="ap-sk--gap" />
                </div>
                <Sk w={70} h={16} />
              </div>
            ))}
          </section>
        </div>
      </Busy>
    </div>
  );
}

/** Páginas internas sem skeleton próprio (perfil, ficha): cabeçalho real e blocos de conteúdo. */
export function GenericPageSkeleton({ title }: { title?: string }) {
  return (
    <div className="lp">
      <AppHeader active="members" />
      <Busy label="Carregando">
        <div className="ap-head">
          <div>{title ? <h1 className="ap-title">{title}</h1> : <Sk w={220} h={40} r={12} />}</div>
        </div>
        <div className="ap-dash-grid" aria-hidden="true" style={{ gridTemplateColumns: "minmax(0, 1fr)" }}>
          {[0, 1].map((i) => (
            <section className="lp-card" key={i}>
              <Sk w={180} h={20} />
              <Sk w="85%" h={14} className="ap-sk--gap" />
              <Sk w="70%" h={14} className="ap-sk--gap" />
              <Sk h={50} r={12} className="ap-sk--gap2" />
            </section>
          ))}
        </div>
      </Busy>
    </div>
  );
}

/** Páginas públicas (landing, login, cadastro): barra com a logo e a forma do conteúdo. */
export function PlainPageSkeleton() {
  return (
    <div className="lp">
      <header className="ap-header">
        <div className="ap-header-in">
          <span className="lp-logo ap-logo" role="img" aria-label="FitBase" />
        </div>
      </header>
      <main className="ap-main" aria-busy="true">
        <span className="ap-sr-only" role="status">
          Carregando
        </span>
        <div aria-hidden="true" className="ap-sk-plain">
          <Sk w="70%" h={46} r={12} />
          <Sk w="45%" h={46} r={12} className="ap-sk--gap" />
          <Sk w="60%" h={16} className="ap-sk--gap2" />
          <Sk w={190} h={52} r={14} className="ap-sk--gap2" />
        </div>
      </main>
    </div>
  );
}
