import { ARCHIVE_ONLY_FIELDS } from "./archive-rules.ts";

/**
 * Cadastro que volta para a lista principal quando um pagamento novo é registrado num desistente.
 * Mantém tudo que o aluno tinha (nome, telefone, e-mail, anamnese...), tira os campos do arquivamento
 * e aplica a renovação. `updatedAt` é preenchido por quem grava (serverTimestamp).
 */
export function buildRestoredMember(
  archived: Record<string, unknown>,
  renewal: { joinedAt: Date; expiry: Date; method: string; paidAt: Date; amount?: number }
): Record<string, unknown> {
  const out: Record<string, unknown> = { ...archived };
  delete out.id;
  for (const f of ARCHIVE_ONLY_FIELDS) delete out[f];
  return {
    ...out,
    status: "ativo",
    joinedAt: renewal.joinedAt.toISOString(),
    expiryDate: renewal.expiry.toISOString(),
    lastPaymentMethod: renewal.method,
    lastPaidAt: renewal.paidAt.toISOString(),
    ...(renewal.amount !== undefined ? { lastPaymentAmount: renewal.amount } : {}),
  };
}
