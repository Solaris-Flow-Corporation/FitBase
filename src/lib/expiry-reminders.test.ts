import { test } from "node:test";
import assert from "node:assert/strict";
import {
  alreadySent,
  daysUntilExpiry,
  decideReminder,
  expiryQueryWindow,
  kindForDays,
  localDateKey,
  markSent,
} from "./expiry-reminders.ts";

// Fortaleza é UTC-3 o ano todo (sem horário de verão). 08:00 em Fortaleza = 11:00Z.
const now = new Date("2026-12-01T11:00:00Z"); // 01/12/2026 08:00 em Fortaleza

test("a data local usa o fuso de Fortaleza, não o UTC", () => {
  assert.equal(localDateKey(new Date("2026-12-02T02:30:00Z")), "2026-12-01"); // 23:30 do dia 1 em Fortaleza
  assert.equal(localDateKey(new Date("2026-12-01T03:00:00Z")), "2026-12-01"); // 00:00 em Fortaleza
  assert.equal(localDateKey(new Date("2026-12-01T02:59:59Z")), "2026-11-30");
});

test("dias até o vencimento contam dias de calendário", () => {
  assert.equal(daysUntilExpiry("2026-12-01T15:00:00Z", now), 0);
  assert.equal(daysUntilExpiry("2026-12-01T05:00:00Z", now), 0); // já passou da hora, mas ainda é o mesmo dia
  assert.equal(daysUntilExpiry("2026-12-04T23:59:00-03:00", now), 3);
  assert.equal(daysUntilExpiry("2026-12-08T00:00:00-03:00", now), 7);
  assert.equal(daysUntilExpiry("2026-11-30T12:00:00Z", now), -1);
});

test("vencimento às 22h de Fortaleza (01h UTC do dia seguinte) conta no dia de Fortaleza", () => {
  // Em UTC já é dia 5, mas em Fortaleza ainda é dia 4: faltam 3 dias, não 4.
  assert.equal(daysUntilExpiry("2026-12-05T01:30:00Z", now), 3);
});

test("a conta não depende de a manhã ou a noite ser o 'agora'", () => {
  const night = new Date("2026-12-02T02:30:00Z"); // 23:30 de 01/12 em Fortaleza
  assert.equal(daysUntilExpiry("2026-12-08T15:00:00Z", night), 7);
  const early = new Date("2026-12-01T03:00:00Z"); // 00:00 de 01/12
  assert.equal(daysUntilExpiry("2026-12-08T15:00:00Z", early), 7);
});

test("atravessa fim de mês e de ano", () => {
  const dec28 = new Date("2026-12-28T11:00:00Z");
  assert.equal(daysUntilExpiry("2027-01-04T15:00:00Z", dec28), 7);
  const feb = new Date("2028-02-25T11:00:00Z"); // 2028 é bissexto
  assert.equal(daysUntilExpiry("2028-03-03T15:00:00Z", feb), 7);
});

test("datas inválidas ou ausentes", () => {
  assert.equal(daysUntilExpiry(null, now), null);
  assert.equal(daysUntilExpiry("", now), null);
  assert.equal(daysUntilExpiry("não é data", now), null);
});

test("só 7, 3 e 0 dias geram aviso", () => {
  assert.equal(kindForDays(7), "d7");
  assert.equal(kindForDays(3), "d3");
  assert.equal(kindForDays(0), "d0");
  for (const d of [8, 6, 5, 4, 2, 1, -1, -7]) assert.equal(kindForDays(d), null, String(d));
  assert.equal(kindForDays(null), null);
});

test("a faixa de consulta cobre de ontem a daqui a 9 dias", () => {
  const w = expiryQueryWindow(now);
  assert.equal(w.startISO, "2026-11-30T11:00:00.000Z");
  assert.equal(w.endISO, "2026-12-10T11:00:00.000Z");
  // todo vencimento em 0..7 dias no fuso de Fortaleza cai dentro da faixa
  assert.ok("2026-12-01T03:00:00.000Z" >= w.startISO && "2026-12-08T02:59:59.000Z" < w.endISO);
});

const member = { status: "ativo", expiryDate: "2026-12-08T15:00:00.000Z", email: "Maria@Exemplo.com" };

test("aluno que vence em 7 dias recebe o aviso d7, com e-mail normalizado", () => {
  const d = decideReminder(member, now);
  assert.ok(d.send);
  assert.equal(d.kind, "d7");
  assert.equal(d.days, 7);
  assert.equal(d.email, "maria@exemplo.com");
  assert.equal(d.expiryDay, "2026-12-08");
});

test("motivos para não enviar", () => {
  const why = (m: object, at = now) => {
    const d = decideReminder({ ...member, ...m }, at);
    return d.send ? "enviar" : d.reason;
  };
  assert.equal(why({ email: "" }), "sem-email");
  assert.equal(why({ email: undefined }), "sem-email");
  assert.equal(why({ email: "maria@" }), "email-invalido");
  assert.equal(why({ emailOptOut: true }), "descadastrado");
  assert.equal(why({ status: "vencido" }), "vencido-manual");
  assert.equal(why({ expiryDate: null }), "sem-vencimento");
  assert.equal(why({ expiryDate: "2026-12-06T15:00:00.000Z" }), "fora-do-dia"); // 5 dias
  assert.equal(why({}), "enviar");
});

test("cada aviso sai uma vez só, e o seguinte continua valendo", () => {
  const sent = markSent(undefined, member.expiryDate, "d7", "2026-12-01T11:00:05.000Z");
  assert.deepEqual(sent, { forExpiry: member.expiryDate, d7: "2026-12-01T11:00:05.000Z" });
  assert.equal(alreadySent(sent, member.expiryDate, "d7"), true);
  assert.equal(alreadySent(sent, member.expiryDate, "d3"), false);

  const again = decideReminder({ ...member, emailReminders: sent }, now);
  assert.deepEqual(again, { send: false, reason: "ja-enviado" });

  const dec5 = new Date("2026-12-05T11:00:00Z"); // faltam 3 dias
  const d3 = decideReminder({ ...member, emailReminders: sent }, dec5);
  assert.ok(d3.send && d3.kind === "d3");

  const afterD3 = markSent(sent, member.expiryDate, "d3", "2026-12-05T11:00:05.000Z");
  assert.deepEqual(Object.keys(afterD3).sort(), ["d3", "d7", "forExpiry"]);
});

test("renovou: o vencimento novo zera os avisos", () => {
  const old = { forExpiry: member.expiryDate, d7: "x", d3: "y", d0: "z" };
  const renewed = { ...member, expiryDate: "2027-01-08T15:00:00.000Z", emailReminders: old };
  assert.equal(alreadySent(old, renewed.expiryDate, "d7"), false);

  const jan1 = new Date("2027-01-01T11:00:00Z");
  const d = decideReminder(renewed, jan1);
  assert.ok(d.send && d.kind === "d7");

  const next = markSent(old, renewed.expiryDate, "d7", "2027-01-01T11:00:05.000Z");
  assert.deepEqual(next, { forExpiry: renewed.expiryDate, d7: "2027-01-01T11:00:05.000Z" }); // sem d3/d0 antigos
});

test("no dia do vencimento sai o aviso d0, mesmo que a hora já tenha passado", () => {
  const m = { ...member, expiryDate: "2026-12-01T08:00:00.000Z" }; // 05:00 em Fortaleza
  const d = decideReminder(m, now);
  assert.ok(d.send && d.kind === "d0");
});
