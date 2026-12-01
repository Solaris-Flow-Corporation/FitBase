import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanEmail, extractEmailFromText, isValidEmail, normalizeEmail } from "./email.ts";

test("normaliza espaços e maiúsculas", () => {
  assert.equal(normalizeEmail("  Maria@Exemplo.COM "), "maria@exemplo.com");
  assert.equal(normalizeEmail(undefined), "");
});

test("valida e-mails comuns e rejeita os incompletos", () => {
  for (const ok of ["a@b.co", "maria.souza+gym@exemplo.com.br", " JOAO@x.com "]) assert.equal(isValidEmail(ok), true, ok);
  for (const bad of ["", "maria", "maria@", "@x.com", "maria@x", "a b@x.com", "a@b.c", "a@@b.com", "a@b.com, c@d.com", "<a@b.com>"]) {
    assert.equal(isValidEmail(bad), false, bad);
  }
});

test("cleanEmail devolve vazio para inválido", () => {
  assert.equal(cleanEmail("Ana@X.com"), "ana@x.com");
  assert.equal(cleanEmail("ana@x"), "");
});

test("extractEmailFromText tira o e-mail e deixa o resto", () => {
  const r = extractEmailFromText("Maria Souza 85 99999-1111 maria85@exemplo.com vence 15/12");
  assert.equal(r.email, "maria85@exemplo.com");
  assert.ok(!r.rest.includes("@"));
  assert.ok(r.rest.includes("99999-1111"));
  assert.deepEqual(extractEmailFromText("Só nome"), { email: "", rest: "Só nome" });
});
