"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { collection, query, orderBy, where, limit, doc, getCountFromServer } from "firebase/firestore";
import { useUser, useFirestore, useCollection, useMemoFirebase, useDoc, setDocumentNonBlocking } from "@/firebase";
import { AppHeader } from "@/components/app/AppHeader";
import { MembersPageSkeleton } from "@/components/app/Skeletons";
import { MembersSkeleton } from "@/components/app/MembersSkeleton";
import { MemberCard } from "@/components/app/MemberCard";
import { ArchivedMemberCard } from "@/components/app/ArchivedMemberCard";
import { Tour, type TourStep } from "@/components/tour/Tour";
import { ImportMembersModal } from "@/components/ImportMembersModal";
import { NewMemberModal } from "@/components/NewMemberModal";
import { TermsAcceptanceModal } from "@/components/TermsAcceptanceModal";
import { demoMembers } from "@/lib/tour-demo";
import { getEffectiveStatus } from "@/lib/member-utils";
import { saveLastSummary } from "@/lib/last-summary";
import { ARCHIVE_COLLECTION, ARCHIVE_AFTER_DAYS } from "@/lib/archive-rules";
import { normalizeText } from "@/lib/format";
import "@/components/landing/landing.css";
import "@/components/app/app.css";

/** Quantos alunos aparecem de cada vez. Cada "Ver mais" soma mais esta quantidade. */
const PAGE_SIZE = 15;

type Filter = "todos" | "ativo" | "vencido" | "desistentes";

const TOUR: TourStep[] = [
  {
    title: "Bem-vindo ao FitBase",
    body: "Em poucos passos você vê onde fica cada coisa nesta tela. Dá para sair quando quiser.",
  },
  {
    target: '[data-tour="nav"]',
    title: "Alunos e Painel",
    body: "Alunos é a lista do dia a dia. O Painel mostra o mês: quanto entrou no caixa e quem está em dia.",
  },
  {
    target: '[data-tour="new-member"]',
    title: "Cadastre um aluno",
    body: "Nome, telefone e plano bastam. Se o aluno já pagou, registre o pagamento na hora.",
  },
  {
    target: '[data-tour="import"]',
    title: "Traga sua lista de alunos",
    body: "Já tem os alunos numa planilha? Envie o arquivo e eles entram de uma vez. Você confere tudo antes de salvar.",
  },
  {
    target: '[data-tour="filters"]',
    title: "Filtre por situação",
    body: "Veja só quem está em dia ou só quem venceu. Em Desistentes ficam os arquivados, com o plano vencido há mais de 30 dias. O número ao lado mostra quantos alunos há em cada grupo.",
  },
  {
    target: '[data-tour="search"]',
    title: "Ache um aluno rápido",
    body: "Digite parte do nome ou do telefone. A lista filtra a cada letra.",
  },
  {
    target: ".ap-card",
    title: "O cartão do aluno",
    body: "Mostra o plano, o vencimento e a situação. Quando o pagamento entra, o selo Pago aparece.",
  },
  {
    target: ".ap-card .lp-pay-actions",
    title: "Registre o pagamento em um toque",
    body: "Escolha Pix ou dinheiro. O plano renova e o novo vencimento é calculado para você.",
  },
  {
    target: ".ap-nudge",
    title: "Cobre pelo WhatsApp",
    body: "Em quem venceu, o botão Cobrar abre a conversa com a mensagem pronta. Em quem vence em breve, ele vira Lembrar.",
  },
  {
    target: '[data-tour="account"]',
    title: "Tema e conta",
    body: "Troque entre claro e escuro, abra o painel de gestão ou saia da conta. O botão Como funciona repete este tour quando quiser.",
  },
];

export default function MembersPage() {
  const { user, isUserLoading } = useUser();
  const db = useFirestore();
  const router = useRouter();
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<Filter>("todos");
  const [isNewMemberModalOpen, setIsNewMemberModalOpen] = useState(false);
  const [tourDemo, setTourDemo] = useState(false);
  const [isImportOpen, setIsImportOpen] = useState(false);

  useEffect(() => {
    if (!isUserLoading && !user) router.replace("/login");
  }, [user, isUserLoading, router]);

  const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE);
  useEffect(() => setVisibleLimit(PAGE_SIZE), [statusFilter]);

  // Só uma busca ou a importação precisam da lista inteira; no dia a dia lemos no máximo 15 por vez.
  const needsAll = (searchTerm.trim() !== "" && statusFilter !== "desistentes") || isImportOpen;
  const membersQuery = useMemoFirebase(() => {
    if (!user || !db) return null;
    const col = collection(db, "users", user.uid, "members");
    if (needsAll) return query(col, orderBy("name", "asc"));
    if (statusFilter === "desistentes") return null;
    const now = new Date().toISOString();
    if (statusFilter === "ativo") return query(col, where("expiryDate", ">=", now), orderBy("expiryDate", "asc"), limit(visibleLimit));
    if (statusFilter === "vencido") return query(col, where("expiryDate", "<", now), orderBy("expiryDate", "desc"), limit(visibleLimit));
    return query(col, orderBy("name", "asc"), limit(visibleLimit));
  }, [user, db, needsAll, statusFilter, visibleLimit]);

  const userRef = useMemoFirebase(() => {
    if (!user || !db) return null;
    return doc(db, "users", user.uid);
  }, [user, db]);

  // Desistentes (arquivados): só são lidos quando a aba está aberta; o número da aba vem de uma contagem barata.
  const isArchivedTab = statusFilter === "desistentes";
  const archivedQuery = useMemoFirebase(() => {
    if (!user || !db || !isArchivedTab) return null;
    const col = collection(db, "users", user.uid, ARCHIVE_COLLECTION);
    return searchTerm.trim() ? query(col, orderBy("name", "asc")) : query(col, orderBy("name", "asc"), limit(visibleLimit));
  }, [user, db, isArchivedTab, searchTerm.trim() !== "", visibleLimit]);
  const { data: archivedRaw, isLoading: isArchivedLoading } = useCollection(archivedQuery);
  const [archivedCount, setArchivedCount] = useState<number | null>(null);
  const archivedLen = archivedRaw?.length;
  useEffect(() => {
    if (!user || !db) return;
    let cancelled = false;
    getCountFromServer(collection(db, "users", user.uid, ARCHIVE_COLLECTION))
      .then((snap) => !cancelled && setArchivedCount(snap.data().count))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [user, db, archivedLen, isArchivedTab]);

  const { data: rawMembers, isLoading } = useCollection(membersQuery);

  // Totais por contagem no servidor: custam bem menos leituras do que baixar todos os alunos.
  const [serverCounts, setServerCounts] = useState<{ todos: number; ativo: number; vencido: number } | null>(null);
  useEffect(() => {
    if (!user || !db) return;
    let cancelled = false;
    const col = collection(db, "users", user.uid, "members");
    const now = new Date().toISOString();
    Promise.all([
      getCountFromServer(col),
      getCountFromServer(query(col, where("expiryDate", ">=", now))),
      getCountFromServer(query(col, where("expiryDate", "<", now))),
    ])
      .then(([all, act, exp]) => !cancelled && setServerCounts({ todos: all.data().count, ativo: act.data().count, vencido: exp.data().count }))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [user, db, rawMembers]);
  const { data: userDoc, isLoading: isUserDocLoading } = useDoc(userRef);

  // Guarda neste navegador o resumo (sem valores em dinheiro) para a tela de login mostrar na próxima vez.
  useEffect(() => {
    if (serverCounts && userDoc) saveLastSummary({ gym: userDoc.gymName || "", total: serverCounts.todos, active: Math.min(serverCounts.ativo, serverCounts.todos) });
  }, [serverCounts, userDoc?.gymName]);

  // O status gravado só reflete a última renovação; o status real vem da data de vencimento.
  const members = useMemo(
    () => rawMembers?.map((m: any) => ({ ...m, status: getEffectiveStatus(m) })) ?? [],
    [rawMembers]
  );

  // Durante o tour, uma conta sem alunos mostra alunos fictícios só para ter o que apontar.
  const showDemo = tourDemo && members.length === 0;
  const demo = useMemo(() => (showDemo ? demoMembers() : []), [showDemo]);
  const source = showDemo ? demo : members;

  const counts = useMemo(
    () => ({
      todos: showDemo ? source.length : serverCounts?.todos ?? source.length,
      ativo: showDemo ? source.filter((m: any) => getEffectiveStatus(m) === "ativo").length : serverCounts?.ativo ?? 0,
      vencido: showDemo ? source.filter((m: any) => getEffectiveStatus(m) === "vencido").length : serverCounts?.vencido ?? 0,
      desistentes: archivedCount ?? 0,
    }),
    [source, showDemo, serverCounts, isArchivedTab, archivedRaw, archivedCount]
  );

  const filteredArchived = useMemo(() => {
    const q = normalizeText(searchTerm.trim());
    const digits = searchTerm.replace(/\D/g, "");
    return (archivedRaw ?? []).filter(
      (m: any) =>
        !q || normalizeText(m.name || "").includes(q) || (digits.length > 0 && (m.phone || "").replace(/\D/g, "").includes(digits))
    );
  }, [archivedRaw, searchTerm]);

  const filtered = useMemo(() => {
    const q = normalizeText(searchTerm.trim());
    const digits = searchTerm.replace(/\D/g, "");
    if (statusFilter === "desistentes") return [];
    return source.map((m: any) => ({ ...m, status: getEffectiveStatus(m) })).filter((m: any) => {
      const matchesSearch =
        !q ||
        normalizeText(m.name || "").includes(q) ||
        (digits.length > 0 && (m.phone || "").replace(/\D/g, "").includes(digits));
      const matchesStatus = statusFilter === "todos" || m.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [source, searchTerm, statusFilter]);

  if (isUserLoading || !user || isUserDocLoading) {
    return <MembersPageSkeleton />;
  }

  const realFee: number = userDoc?.monthlyFee || 0;
  const monthlyFee = showDemo && realFee <= 0 ? 120 : realFee;
  const gymName: string = userDoc?.gymName || "FitBase";
  const showTermsModal = !userDoc || !userDoc.acceptedTerms;
  const hasFilters = statusFilter !== "todos" || searchTerm.trim() !== "";
  const clearFilters = () => {
    setStatusFilter("todos");
    setSearchTerm("");
  };

  const FILTERS: { key: Filter; label: string }[] = [
    { key: "todos", label: "Todos" },
    { key: "ativo", label: "Ativos" },
    { key: "vencido", label: "Vencidos" },
    { key: "desistentes", label: "Desistentes" },
  ];

  return (
    <div className="lp">
      <AppHeader active="members" />

      <main className="ap-main">
        <div className="ap-head">
          <div>
            <h1 className="ap-title">Alunos</h1>
            <p className="ap-sub">{gymName}</p>
          </div>
          <div className="ap-head-actions">
            <button type="button" className="lp-btn lp-btn-ghost" data-tour="import" onClick={() => setIsImportOpen(true)}>
              Importar planilha
            </button>
            <button type="button" className="lp-btn lp-btn-primary" data-tour="new-member" onClick={() => setIsNewMemberModalOpen(true)}>
              Novo aluno
            </button>
          </div>
        </div>

        {monthlyFee <= 0 && !showDemo && (
          <div className="ap-notice" role="status">
            <span>A mensalidade ainda não foi definida, então não dá para registrar renovações.</span>
            <Link href="/dashboard">Definir no painel</Link>
          </div>
        )}

        {showDemo && (
          <div className="ap-notice ap-notice--demo" role="status">
            <span>Estes alunos são fictícios, só para mostrar o tour. Eles somem quando o tour termina.</span>
          </div>
        )}

        {!isLoading && (showDemo ? false : serverCounts?.todos === 0) && !archivedCount && !isArchivedTab && !needsAll ? (
          <div className="ap-empty">
            <div className="ap-empty-art" aria-hidden="true" />
            <h2>Sua lista ainda está vazia</h2>
            <p>Cadastre o primeiro aluno ou traga a planilha que você já tem.</p>
            <div className="ap-empty-actions">
              <button type="button" className="lp-btn lp-btn-primary" onClick={() => setIsNewMemberModalOpen(true)}>
                Cadastrar aluno
              </button>
              <button type="button" className="lp-btn lp-btn-ghost" onClick={() => setIsImportOpen(true)}>
                Importar planilha
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="ap-toolbar">
              <div className="ap-filters" data-tour="filters" role="group" aria-label="Filtrar por situação">
                {FILTERS.map((f) => (
                  <button key={f.key} type="button" aria-pressed={statusFilter === f.key} onClick={() => setStatusFilter(f.key)}>
                    {f.label} <b>{f.key === "desistentes" ? (archivedCount === null ? "" : counts.desistentes) : !showDemo && !serverCounts ? "" : counts[f.key]}</b>
                  </button>
                ))}
              </div>
              <div className="ap-search" data-tour="search">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                  <circle cx="11" cy="11" r="7" />
                  <path d="M20 20l-3.5-3.5" />
                </svg>
                <input
                  type="search"
                  placeholder="Buscar por nome ou telefone"
                  aria-label="Buscar aluno por nome ou telefone"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>
            </div>

            {isArchivedTab ? (
              archivedRaw === null || isArchivedLoading ? (
                <MembersSkeleton />
              ) : filteredArchived.length > 0 ? (
                <>
                  <p className="ap-count-note">
                    Alunos com o plano vencido há mais de {ARCHIVE_AFTER_DAYS} dias ficam aqui. Quando você registra um pagamento, o aluno volta para a lista de alunos.
                  </p>
                  <ul className="ap-list">
                    {filteredArchived.map((m: any) => (
                      <ArchivedMemberCard key={m.id} member={m} userId={user.uid} monthlyFee={monthlyFee} />
                    ))}
                  </ul>
                  {!searchTerm.trim() && archivedCount !== null && archivedCount > archivedRaw.length && (
                    <div className="ap-more">
                      <p className="ap-count-note" aria-live="polite">
                        Mostrando {archivedRaw.length} de {archivedCount} desistentes.
                      </p>
                      <button type="button" className="ap-renew" onClick={() => setVisibleLimit((n) => n + PAGE_SIZE)}>
                        Ver mais
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <div className="ap-empty">
                  <h2>{searchTerm.trim() ? "Nenhum desistente encontrado" : "Nenhum desistente"}</h2>
                  <p>
                    {searchTerm.trim()
                      ? "Confira a grafia da busca."
                      : `Quem ficar mais de ${ARCHIVE_AFTER_DAYS} dias com o plano vencido aparece aqui, arquivado automaticamente.`}
                  </p>
                </div>
              )
            ) : isLoading ? (
              <MembersSkeleton />
            ) : filtered.length > 0 ? (
              <ul
                className="ap-list"
                ref={(el) => {
                  // `inert` bloqueia clique e teclado nos alunos de exemplo (definido na mão: nem toda versão do React o repassa).
                  if (!el) return;
                  if (showDemo) el.setAttribute("inert", "");
                  else el.removeAttribute("inert");
                }}
              >
                {filtered.map((m) => (
                  <MemberCard key={m.id} member={m} userId={user.uid} monthlyFee={monthlyFee} gymName={gymName} />
                ))}
              </ul>
            ) : (
              <div className="ap-empty">
                <h2>Nenhum aluno encontrado</h2>
                <p>Confira a grafia ou mude o filtro para ver mais alunos.</p>
                {hasFilters && (
                  <button type="button" className="ap-renew" onClick={clearFilters}>
                    Limpar filtros
                  </button>
                )}
              </div>
            )}

            {!isArchivedTab && !needsAll && !showDemo && !isLoading && rawMembers && counts[statusFilter as "todos"] > rawMembers.length && (
              <div className="ap-more">
                <p className="ap-count-note" aria-live="polite">
                  Mostrando {rawMembers.length} de {counts[statusFilter as "todos"]} alunos.
                </p>
                <button type="button" className="ap-renew" onClick={() => setVisibleLimit((n) => n + PAGE_SIZE)}>
                  Ver mais
                </button>
              </div>
            )}

            {!isArchivedTab && needsAll && !isLoading && filtered.length > 0 && hasFilters && (
              <p className="ap-count-note" aria-live="polite">
                Mostrando {filtered.length} de {counts.todos} alunos.
              </p>
            )}
          </>
        )}
      </main>

      <Tour
        steps={TOUR}
        autoStart={userDoc?.tourPending === true && !showTermsModal && !isLoading}
        onStart={() => {
          setTourDemo(true);
          // Marca como visto já no início: o tour automático aparece uma única vez.
          if (userDoc?.tourPending && userRef) setDocumentNonBlocking(userRef, { tourPending: false }, { merge: true });
        }}
        onEnd={() => setTourDemo(false)}
      />
      <ImportMembersModal isOpen={isImportOpen} onClose={() => setIsImportOpen(false)} existing={members} />
      <NewMemberModal isOpen={isNewMemberModalOpen} onClose={() => setIsNewMemberModalOpen(false)} monthlyFee={monthlyFee} />
      <TermsAcceptanceModal isOpen={showTermsModal} />
    </div>
  );
}

