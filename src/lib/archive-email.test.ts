import { test } from "node:test";
import assert from "node:assert/strict";
import { renderArchiveEmail } from "./archive-email.ts";

const base = {
  memberName: "Maria Souza",
  gymName: "Academia Força",
  expiryDay: "2026-11-01",
  archiveDay: "2026-12-01",
  unsubscribeUrl: "https://app.exemplo.com/api/email/unsubscribe?u=a&m=b&t=c",
  ownerEmail: "dono@academia.com",
};

test("aviso diz que será arquivado no FitBase da academia, na data", () => {
  const r = renderArchiveEmail({ ...base, kind: "a7" });
  assert.equal(r.subject, "Seu cadastro será arquivado na Academia Força");
  assert.match(r.text, /será arquivado no FitBase da Academia Força no dia 01\/12\/2026/);
  assert.match(r.text, /venceu em 01\/11\/2026/);
  assert.match(r.html, /Arquivamento em/);
});

test("confirmação diz que foi arquivado e como voltar", () => {
  const r = renderArchiveEmail({ ...base, kind: "a0", archiveDay: undefined });
  assert.equal(r.subject, "Seu cadastro foi arquivado na Academia Força");
  assert.match(r.text, /foi arquivado no FitBase da Academia Força/);
  assert.match(r.text, /registrar o pagamento, você volta para a lista de alunos/);
  assert.ok(!/Arquivamento em/.test(r.html));
});

test("link de descadastro, nome escapado e botão só com e-mail do dono", () => {
  const r = renderArchiveEmail({ ...base, kind: "a7", gymName: "<b>Força</b>" });
  assert.ok(r.html.includes("t=c") && r.text.includes(base.unsubscribeUrl));
  assert.ok(!r.html.includes("<b>Força"));
  assert.ok(r.html.includes("mailto:dono@academia.com"));
  assert.ok(!renderArchiveEmail({ ...base, kind: "a7", ownerEmail: undefined }).html.includes("mailto:"));
});

test("aviso sem data de arquivamento diz 'em 7 dias'", () => {
  const r = renderArchiveEmail({ ...base, kind: "a7", archiveDay: undefined });
  assert.match(r.text, /em 7 dias/);
});
