import { test } from "node:test";
import assert from "node:assert/strict";
import { escapeHtml, formatDay, renderReminderEmail } from "./reminder-email.ts";

const base = {
  kind: "d7" as const,
  memberName: "Maria Souza",
  gymName: "Academia Força",
  plan: "mensal",
  expiryDay: "2026-12-08",
  unsubscribeUrl: "https://app.exemplo.com/api/email/unsubscribe?u=a&m=b&t=c",
  ownerEmail: "dono@academia.com",
};

test("assunto e texto de cada aviso", () => {
  assert.equal(renderReminderEmail({ ...base, kind: "d7" }).subject, "Seu plano vence em 7 dias");
  assert.equal(renderReminderEmail({ ...base, kind: "d3" }).subject, "Seu plano vence em 3 dias");
  const d0 = renderReminderEmail({ ...base, kind: "d0" });
  assert.equal(d0.subject, "Seu plano vence hoje");
  assert.match(d0.text, /vence hoje, dia 08\/12\/2026/);
  assert.match(d0.text, /Oi, Maria!/);
});

test("o link de descadastro está no HTML e no texto", () => {
  const r = renderReminderEmail(base);
  assert.ok(r.html.includes("t=c"));
  assert.ok(r.text.includes(base.unsubscribeUrl));
  assert.match(r.html, /Parar de receber avisos/);
});

test("nomes com HTML não escapam do e-mail", () => {
  const r = renderReminderEmail({ ...base, memberName: '<script>x</script> "Zé"', gymName: "<b>Força</b> & Cia" });
  assert.ok(!r.html.includes("<script>"));
  assert.ok(!r.html.includes("<b>Força"));
  assert.ok(r.html.includes("&lt;b&gt;Força&lt;/b&gt; &amp; Cia"));
});

test("sem e-mail do dono não há botão; com ele há mailto", () => {
  assert.ok(renderReminderEmail(base).html.includes("mailto:dono@academia.com"));
  const r = renderReminderEmail({ ...base, ownerEmail: undefined });
  assert.ok(!r.html.includes("mailto:"));
  assert.match(r.text, /fale com a academia/);
});

test("é viewport de celular, uma coluna e sem imagens externas", () => {
  const { html } = renderReminderEmail(base);
  assert.match(html, /name="viewport"/);
  assert.match(html, /max-width:480px/);
  assert.ok(!/<img/i.test(html));
});

test("formata o dia", () => {
  assert.equal(formatDay("2026-12-08"), "08/12/2026");
  assert.equal(escapeHtml(`a&b<"'`), "a&amp;b&lt;&quot;&#39;");
});
