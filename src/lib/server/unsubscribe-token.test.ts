import { test } from "node:test";
import assert from "node:assert/strict";
import { buildUnsubscribeUrl, isSafeId, signUnsubscribe, verifyUnsubscribe } from "./unsubscribe-token.ts";

const secret = "segredo-de-teste-0123456789";

test("o token confere só para o aluno certo e o segredo certo", () => {
  const t = signUnsubscribe(secret, "uid1", "mem1");
  assert.equal(verifyUnsubscribe(secret, "uid1", "mem1", t), true);
  assert.equal(verifyUnsubscribe(secret, "uid1", "mem2", t), false);
  assert.equal(verifyUnsubscribe(secret, "uid2", "mem1", t), false);
  assert.equal(verifyUnsubscribe("outro-segredo-0123456789", "uid1", "mem1", t), false);
  assert.equal(verifyUnsubscribe(secret, "uid1", "mem1", t.slice(0, -1) + (t.endsWith("A") ? "B" : "A")), false);
  assert.equal(verifyUnsubscribe(secret, "uid1", "mem1", ""), false);
  assert.equal(verifyUnsubscribe(secret, "uid1", "mem1", null), false);
});

test("ids com barra ou vazios são recusados", () => {
  assert.equal(isSafeId("abc_DEF-123"), true);
  for (const bad of ["", "a/b", "../x", "a b", "a".repeat(129), null, undefined]) assert.equal(isSafeId(bad as any), false, String(bad));
  const t = signUnsubscribe(secret, "uid1", "a/b");
  assert.equal(verifyUnsubscribe(secret, "uid1", "a/b", t), false);
});

test("o link tem os três parâmetros e funciona de volta", () => {
  const url = new URL(buildUnsubscribeUrl("https://app.exemplo.com", secret, "uid1", "mem1"));
  assert.equal(url.origin + url.pathname, "https://app.exemplo.com/api/email/unsubscribe");
  assert.equal(verifyUnsubscribe(secret, url.searchParams.get("u")!, url.searchParams.get("m")!, url.searchParams.get("t")), true);
});
