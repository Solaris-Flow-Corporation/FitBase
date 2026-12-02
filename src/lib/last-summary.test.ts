import test from "node:test";
import assert from "node:assert/strict";
import { parseLastSummary } from "./last-summary.ts";

const ok = { gym: "Academia Força", total: 128, active: 94, at: "2026-12-01T12:00:00.000Z" };

test("lê um resumo válido", () => {
  assert.deepEqual(parseLastSummary(JSON.stringify(ok)), ok);
});

test("ignora vazio, texto estragado e valores impossíveis", () => {
  assert.equal(parseLastSummary(null), null);
  assert.equal(parseLastSummary("{oi"), null);
  assert.equal(parseLastSummary(JSON.stringify({ ...ok, active: 200 })), null);
  assert.equal(parseLastSummary(JSON.stringify({ ...ok, total: -1 })), null);
  assert.equal(parseLastSummary(JSON.stringify({ ...ok, at: "ontem" })), null);
});

test("não deixa o nome da academia crescer sem limite", () => {
  const r = parseLastSummary(JSON.stringify({ ...ok, gym: "x".repeat(500) }));
  assert.equal(r?.gym.length, 60);
});
