import { test } from "node:test";
import assert from "node:assert/strict";
import { archiveQueryCutoffISO, daysOverdue, decideArchive, WARN_AFTER_DAYS } from "./archive-rules.ts";
import { addDaysToKey, markSent } from "./expiry-reminders.ts";

// Fortaleza = UTC-3. Vencimento em 01/11/2026 ao meio-dia (15:00Z).
const expiryDate = "2026-11-01T15:00:00.000Z";
const at = (day: string) => new Date(`${day}T11:00:00Z`); // 08:00 em Fortaleza
const member = { expiryDate, email: "Maria@Exemplo.com" };

test("dias de vencido contam em dias de calendário de Fortaleza", () => {
  assert.equal(daysOverdue(expiryDate, at("2026-11-01")), 0);
  assert.equal(daysOverdue(expiryDate, at("2026-11-24")), 23);
  assert.equal(daysOverdue(expiryDate, at("2026-12-01")), 30);
  assert.equal(daysOverdue(expiryDate, at("2026-10-30")), -2);
  assert.equal(daysOverdue(null, at("2026-12-01")), null);
  assert.equal(daysOverdue("lixo", at("2026-12-01")), null);
});

test("antes do dia 23 nada acontece", () => {
  for (const day of ["2026-10-20", "2026-11-01", "2026-11-23"]) {
    assert.deepEqual(decideArchive(member, at(day)), { action: "none", reason: "cedo" }, day);
  }
  assert.deepEqual(decideArchive({ ...member, expiryDate: null }, at("2026-12-01")), { action: "none", reason: "sem-vencimento" });
});

test("dia 23: avisa que será arquivado em 7 dias, no dia 30", () => {
  const d = decideArchive(member, at("2026-11-24"));
  assert.ok(d.action === "warn");
  assert.equal(d.email, "maria@exemplo.com");
  assert.equal(d.expiryDay, "2026-11-01");
  assert.equal(d.archiveDay, "2026-12-01");
});

test("depois de avisado, espera até completar 7 dias do aviso", () => {
  const warned = markSent(undefined, expiryDate, "a7", "2026-11-24T11:00:05.000Z");
  const m = { ...member, emailReminders: warned };
  assert.deepEqual(decideArchive(m, at("2026-11-25")), { action: "none", reason: "aguardando" });
  assert.deepEqual(decideArchive(m, at("2026-11-30")), { action: "none", reason: "aguardando" });
  const d = decideArchive(m, at("2026-12-01"));
  assert.ok(d.action === "archive");
  assert.deepEqual(d.notify, { email: "maria@exemplo.com", expiryDate, expiryDay: "2026-11-01" });
});

test("não manda o e-mail de arquivado duas vezes", () => {
  let st = markSent(undefined, expiryDate, "a7", "2026-11-24T11:00:05.000Z");
  st = markSent(st, expiryDate, "a0", "2026-12-01T11:00:05.000Z");
  const d = decideArchive({ ...member, emailReminders: st }, at("2026-12-01"));
  assert.deepEqual(d, { action: "archive", notify: null });
});

test("sem e-mail, descadastrado ou e-mail inválido: arquiva no dia 30, sem e-mail", () => {
  for (const m of [{ expiryDate }, { expiryDate, email: "" }, { expiryDate, email: "maria@" }, { ...member, emailOptOut: true }]) {
    assert.deepEqual(decideArchive(m, at("2026-11-24")), { action: "none", reason: "aguardando" });
    assert.deepEqual(decideArchive(m, at("2026-12-01")), { action: "archive", notify: null });
  }
});

test("aluno antigo (vencido há muito) é avisado primeiro e arquivado 7 dias depois", () => {
  const old = { expiryDate: "2026-06-01T15:00:00.000Z", email: "a@b.co" };
  const day1 = decideArchive(old, at("2026-12-01"));
  assert.ok(day1.action === "warn");
  assert.equal(day1.archiveDay, "2026-12-08");
  const warned = { ...old, emailReminders: markSent(undefined, old.expiryDate, "a7", "2026-12-01T11:00:05.000Z") };
  assert.deepEqual(decideArchive(warned, at("2026-12-07")), { action: "none", reason: "aguardando" });
  assert.ok(decideArchive(warned, at("2026-12-08")).action === "archive");
});

test("se o cron pulou dias, o aviso atrasado empurra o arquivamento", () => {
  const d = decideArchive(member, at("2026-11-27")); // dia 26
  assert.ok(d.action === "warn");
  assert.equal(d.archiveDay, "2026-12-04");
});

test("aviso de outro vencimento (renovou e venceu de novo) não vale", () => {
  const stale = { forExpiry: "2026-01-01T15:00:00.000Z", a7: "2026-01-24T11:00:00.000Z", a0: "2026-02-01T11:00:00.000Z" };
  const d = decideArchive({ ...member, emailReminders: stale }, at("2026-11-24"));
  assert.ok(d.action === "warn");
});

test("marca com data inválida não trava o arquivamento", () => {
  const st = { forExpiry: expiryDate, a7: "não é data" };
  const d = decideArchive({ ...member, emailReminders: st }, at("2026-12-01"));
  assert.ok(d.action === "archive");
});

test("a consulta ao Firestore cobre todos os que podem estar no dia 23", () => {
  const now = at("2026-12-01");
  const cutoff = archiveQueryCutoffISO(now);
  assert.equal(cutoff, "2026-11-09T11:00:00.000Z");
  // vencimento no começo do dia de Fortaleza do dia 23 (00:00 -03 = 03:00Z) ainda entra
  const edge = `${addDaysToKey("2026-12-01", -(WARN_AFTER_DAYS))}T03:00:00.000Z`;
  assert.ok(edge < cutoff);
});
