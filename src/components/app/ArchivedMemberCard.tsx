"use client";

import { useState } from "react";
import * as AlertDialog from "@radix-ui/react-alert-dialog";
import { collection, doc, getDocs, query, serverTimestamp, where, writeBatch } from "firebase/firestore";
import { useFirestore } from "@/firebase";
import { useToast } from "@/hooks/use-toast";
import "@/components/landing/landing.css";
import { WhatsAppIcon } from "@/components/app/MemberCard";
import { ARCHIVE_COLLECTION } from "@/lib/archive-rules";
import { buildRestoredMember } from "@/lib/archive-restore";
import { formatBRL, initialsOf } from "@/lib/format";
import { getPlanPrice, getRenewalDates } from "@/lib/member-utils";
import { waLink } from "@/lib/whatsapp";

type Method = "pix" | "cedula";
const METHOD_LABEL: Record<Method, string> = { pix: "Pix", cedula: "Dinheiro" };
const METHODS: Method[] = ["pix", "cedula"];
const PLAN_LABEL: Record<string, string> = { mensal: "Mensal", trimestral: "Trimestral", anual: "Anual" };

type Props = { member: any; userId: string; monthlyFee: number };

/**
 * Cartão de quem foi arquivado (Desistentes). Mostra só o selo "Arquivado", no mesmo estilo do "Pago",
 * e os botões Pix e Dinheiro. Registrar o pagamento devolve o aluno para a lista principal, em dia.
 */
export function ArchivedMemberCard({ member, userId, monthlyFee }: Props) {
  const db = useFirestore();
  const { toast } = useToast();
  const [busy, setBusy] = useState<Method | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const hasFee = monthlyFee > 0;
  const price = getPlanPrice(member.plan, monthlyFee);
  const cleanPhone = (member.phone || "").replace(/\D/g, "");
  const expiredOn = member.archivedFromExpiry || member.expiryDate;
  const expiredLabel = expiredOn && !isNaN(new Date(expiredOn).getTime()) ? new Date(expiredOn).toLocaleDateString("pt-BR") : "";
  const subtitle = `${PLAN_LABEL[member.plan] || member.plan}${expiredLabel ? ` · venceu em ${expiredLabel}` : ""}`;

  const pay = async (method: Method) => {
    if (busy) return;
    if (!hasFee) {
      toast({
        variant: "destructive",
        title: "Mensalidade não configurada",
        description: "Defina o valor da mensalidade no Painel para registrar pagamentos.",
      });
      return;
    }

    const now = new Date();
    // Venceu há mais de 30 dias: o novo período começa agora.
    const { joinedAt, expiry } = getRenewalDates(member, now);

    setBusy(method);
    try {
      // Pagamento, volta para a lista e saída dos desistentes na mesma operação: ou tudo grava, ou nada.
      const batch = writeBatch(db);
      batch.set(doc(collection(db, "users", userId, "payments")), {
        userId,
        memberId: member.id,
        memberName: member.name,
        amount: price,
        status: "pago",
        paymentMethod: method,
        dueDate: now.toISOString(),
        paidAt: now.toISOString(),
        createdAt: serverTimestamp(),
        type: "renovacao",
      });
      batch.set(doc(db, "users", userId, "members", member.id), {
        ...buildRestoredMember(member, { joinedAt, expiry, method, paidAt: now, amount: price }),
        updatedAt: serverTimestamp(),
      });
      batch.delete(doc(db, "users", userId, ARCHIVE_COLLECTION, member.id));
      await batch.commit();

      toast({
        title: "Pagamento registrado",
        description: `${member.name} voltou para a lista de alunos, em dia até ${expiry.toLocaleDateString("pt-BR")}.`,
      });
    } catch (error) {
      console.error("Erro ao reativar aluno:", error);
      toast({
        variant: "destructive",
        title: "Pagamento não registrado",
        description: "Nada foi alterado. Confira a conexão e tente de novo.",
      });
      setBusy(null);
    }
  };

  // Exclusão definitiva (LGPD): apaga o cadastro e tira o nome dos pagamentos antigos, que seguem nos totais.
  const remove = async () => {
    if (deleting || !db) return;
    setDeleting(true);
    try {
      const paid = await getDocs(query(collection(db, "users", userId, "payments"), where("memberId", "==", member.id)));
      const docs = paid.docs;
      // Lotes de até 400 operações; o cadastro só sai no último, depois de os pagamentos ficarem sem nome.
      for (let i = 0; i < docs.length || i === 0; i += 400) {
        const batch = writeBatch(db);
        const chunk = docs.slice(i, i + 400);
        chunk.forEach((d) => batch.update(d.ref, { memberName: "Aluno excluído" }));
        if (i + 400 >= docs.length) batch.delete(doc(db, "users", userId, ARCHIVE_COLLECTION, member.id));
        await batch.commit();
      }
      toast({ title: "Cadastro excluído", description: `Os dados de ${member.name} foram apagados.` });
    } catch (error) {
      console.error("Erro ao excluir desistente:", error);
      toast({ variant: "destructive", title: "Cadastro não excluído", description: "Confira a conexão e tente de novo." });
      setDeleting(false);
    }
  };

  return (
    <li className="lp-mini lp-pay ap-card">
      <div className="lp-pay-row ap-card-head">
        <span className="lp-avatar" aria-hidden="true">
          {initialsOf(member.name)}
        </span>
        <span className="lp-app-who">
          <strong title={member.name}>{member.name}</strong>
          <small>{subtitle}</small>
        </span>
      </div>

      <p className="ap-contact">
        {cleanPhone ? (
          <a href={waLink(member.phone)} target="_blank" rel="noopener noreferrer" aria-label={`Abrir WhatsApp de ${member.name}`}>
            <WhatsAppIcon />
            {member.phone}
          </a>
        ) : (
          <span>Sem telefone</span>
        )}
      </p>

      <div className="lp-pay-total">
        <span>Valor</span>
        <span className="lp-stamp lp-stamp--archived">Arquivado</span>
        <strong>{hasFee ? formatBRL(price) : "Sem valor"}</strong>
      </div>

      <div className="lp-pay-actions">
        {METHODS.map((m) => (
          <button
            key={m}
            type="button"
            className={`lp-pay-btn${busy === m ? " is-busy" : ""}`}
            disabled={!!busy}
            aria-label={`${hasFee ? "Pagar" : "Registrar"} ${formatBRL(price)} de ${member.name} no ${METHOD_LABEL[m]} e voltar para a lista de alunos`}
            onClick={() => pay(m)}
          >
            {METHOD_LABEL[m]}
          </button>
        ))}
      </div>

      <AlertDialog.Root open={confirmOpen} onOpenChange={(o) => !deleting && setConfirmOpen(o)}>
        <AlertDialog.Trigger asChild>
          <button type="button" className="ap-card-delete" disabled={!!busy || deleting}>
            Excluir cadastro
          </button>
        </AlertDialog.Trigger>
        <AlertDialog.Portal>
          <AlertDialog.Overlay className="ap-overlay" />
          <AlertDialog.Content className="lp ap-modal">
            <AlertDialog.Title className="ap-modal-title">Excluir {(member.name || "aluno").split(" ")[0]} para sempre?</AlertDialog.Title>
            <AlertDialog.Description className="ap-modal-sub">
              Nome, telefone e e-mail serão apagados e não dá para desfazer. Os pagamentos já registrados continuam nos totais do Painel, sem o nome do aluno.
            </AlertDialog.Description>
            <div className="ap-modal-actions">
              <AlertDialog.Cancel className="ap-modal-cancel" disabled={deleting}>
                Cancelar
              </AlertDialog.Cancel>
              <button
                type="button"
                className="lp-btn ap-modal-submit ap-modal-danger"
                disabled={deleting}
                onClick={(e) => {
                  e.preventDefault();
                  remove();
                }}
              >
                {deleting ? "Excluindo" : "Excluir definitivamente"}
              </button>
            </div>
          </AlertDialog.Content>
        </AlertDialog.Portal>
      </AlertDialog.Root>
    </li>
  );
}
