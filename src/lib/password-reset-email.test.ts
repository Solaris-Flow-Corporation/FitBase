import { test } from "node:test";
import assert from "node:assert/strict";
import { renderPasswordResetEmail } from "./password-reset-email.ts";

const resetUrl = "https://projeto.firebaseapp.com/__/auth/action?mode=resetPassword&oobCode=abc&lang=pt-BR";

test("o link está no botão (com & escapado) e no texto puro", () => {
  const r = renderPasswordResetEmail({ resetUrl });
  assert.equal(r.subject, "Crie uma nova senha no FitBase");
  assert.ok(r.html.includes('href="https://projeto.firebaseapp.com/__/auth/action?mode=resetPassword&amp;oobCode=abc&amp;lang=pt-BR"'));
  assert.ok(r.text.includes(resetUrl));
});

test("link com aspas não escapa do atributo", () => {
  const r = renderPasswordResetEmail({ resetUrl: 'https://x.com/"><script>x</script>' });
  assert.ok(!r.html.includes("<script>"));
});

test("mobile, sem imagens e com aviso de quem não pediu", () => {
  const { html, text } = renderPasswordResetEmail({ resetUrl });
  assert.match(html, /name="viewport"/);
  assert.ok(!/<img/i.test(html));
  assert.match(text, /ignorar este e-mail/);
});
