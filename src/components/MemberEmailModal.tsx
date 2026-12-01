"use client";

import { useEffect, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { deleteField, doc, serverTimestamp, updateDoc } from "firebase/firestore";
import { useFirestore } from "@/firebase";
import { useToast } from "@/hooks/use-toast";
import { cleanEmail, isValidEmail } from "@/lib/email";
import "@/components/landing/landing.css";
import "@/components/app/app.css";

interface Props {
  isOpen: boolean;
  onClose: () => void;
  userId: string;
  member: any;
}

/** Adiciona, troca ou apaga o e-mail de um aluno que já está na lista. */
export function MemberEmailModal({ isOpen, onClose, userId, member }: Props) {
  const db = useFirestore();
  const { toast } = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [email, setEmail] = useState("");
  const [attempted, setAttempted] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setEmail(member?.email || "");
    setAttempted(false);
  }, [isOpen, member?.email]);

  const firstName = (member?.name || "").split(" ")[0];
  const error = email.trim() && !isValidEmail(email) ? "Confira o e-mail: ele parece incompleto." : "";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || !db || !member) return;
    setAttempted(true);
    if (error) return inputRef.current?.focus();

    const next = cleanEmail(email);
    setSaving(true);
    try {
      await updateDoc(doc(db, "users", userId, "members", member.id), {
        email: next ? next : deleteField(),
        updatedAt: serverTimestamp(),
      });
      toast({
        title: next ? "E-mail salvo" : "E-mail removido",
        description: next ? `${member.name} vai receber os avisos de vencimento em ${next}.` : `${member.name} não recebe mais avisos por e-mail.`,
      });
      onClose();
    } catch (err) {
      console.error("Erro ao salvar e-mail do aluno:", err);
      toast({
        variant: "destructive",
        title: "E-mail não salvo",
        description: "Nada foi alterado. Confira a conexão e tente de novo.",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog.Root open={isOpen} onOpenChange={(o) => !o && !saving && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="ap-overlay" />
        <Dialog.Content
          className="lp ap-modal"
          aria-describedby="me-desc"
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            inputRef.current?.focus();
          }}
        >
          <form onSubmit={handleSubmit} noValidate>
            <div className="ap-modal-head">
              <div>
                <Dialog.Title className="ap-modal-title">E-mail de {firstName || "aluno"}</Dialog.Title>
                <Dialog.Description id="me-desc" className="ap-modal-sub">
                  Para avisar do vencimento do plano 7 dias antes, 3 dias antes e no dia.
                </Dialog.Description>
              </div>
              <Dialog.Close className="ap-modal-x" aria-label="Fechar" disabled={saving}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </Dialog.Close>
            </div>

            <div className="ap-fields">
              <div>
                <label className="ap-label" htmlFor="me-email">
                  E-mail <span className="ap-optional">(deixe vazio para remover)</span>
                </label>
                <input
                  id="me-email"
                  ref={inputRef}
                  className="ap-input"
                  type="email"
                  inputMode="email"
                  autoComplete="off"
                  autoCapitalize="none"
                  placeholder="aluno@exemplo.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={saving}
                  aria-invalid={attempted && !!error}
                  aria-describedby={attempted && error ? "me-email-err me-email-lgpd" : "me-email-lgpd"}
                />
                {attempted && error && (
                  <p className="ap-field-error" id="me-email-err" role="alert">
                    {error}
                  </p>
                )}
                <p className="ap-field-hint" id="me-email-lgpd">
                  Use só se o aluno concordou em receber avisos do plano por e-mail. Todo e-mail traz um link para ele parar de receber, e você pode apagar o endereço quando quiser.
                </p>
                {member?.emailOptOut && (
                  <p className="ap-field-hint" role="status">
                    <strong>{firstName}</strong> pediu para não receber avisos por e-mail. Mesmo com o endereço salvo, nenhum aviso será enviado.
                  </p>
                )}
              </div>
            </div>

            <div className="ap-modal-actions">
              <button type="button" className="ap-modal-cancel" onClick={onClose} disabled={saving}>
                Cancelar
              </button>
              <button type="submit" className="lp-btn lp-btn-primary ap-modal-submit" disabled={saving}>
                {saving ? "Salvando" : "Salvar e-mail"}
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
