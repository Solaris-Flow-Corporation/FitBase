import { test } from "node:test";
import assert from "node:assert/strict";
import { buildRestoredMember } from "./archive-restore.ts";

const archived = {
  id: "m1",
  userId: "u1",
  name: "Maria Souza",
  phone: "(82) 99999-1111",
  email: "maria@exemplo.com",
  emailOptOut: true,
  plan: "trimestral",
  status: "vencido",
  joinedAt: "2026-05-01T15:00:00.000Z",
  expiryDate: "2026-08-01T15:00:00.000Z",
  emailReminders: { forExpiry: "2026-08-01T15:00:00.000Z", a7: "x", a0: "y" },
  archivedAt: "2026-09-01T11:00:00.000Z",
  archivedFromExpiry: "2026-08-01T15:00:00.000Z",
  anamnese: { objetivo: "emagrecer" },
};

test("volta ativo, com o plano renovado, mantendo os dados do aluno", () => {
  const now = new Date("2026-12-01T14:00:00Z");
  const expiry = new Date("2027-03-01T14:00:00Z"); // trimestral a partir de hoje
  const r = buildRestoredMember(archived, { joinedAt: now, expiry, method: "pix", paidAt: now });
  assert.equal(r.status, "ativo");
  assert.equal(r.joinedAt, now.toISOString()); // venceu há tempos: o novo período começa agora
  assert.equal(r.expiryDate, "2027-03-01T14:00:00.000Z"); // trimestral
  assert.equal(r.lastPaymentMethod, "pix");
  assert.equal(r.lastPaidAt, now.toISOString());
  for (const k of ["name", "phone", "email", "plan", "userId", "anamnese"]) assert.deepEqual((r as any)[k], (archived as any)[k], k);
  assert.equal(r.emailOptOut, true, "quem se descadastrou continua descadastrado");
});

test("não leva os campos do arquivamento nem o id", () => {
  const now = new Date("2026-12-01T14:00:00Z");
  const r = buildRestoredMember(archived, { joinedAt: now, expiry: new Date("2027-03-01T14:00:00Z"), method: "cedula", paidAt: now });
  for (const k of ["id", "archivedAt", "archivedFromExpiry", "emailReminders"]) assert.ok(!(k in r), k);
});
