import { test } from "node:test";
import assert from "node:assert/strict";
import { parseServiceAccount } from "./service-account.ts";

const key = { type: "service_account", project_id: "meu-projeto", client_email: "x@meu-projeto.iam.gserviceaccount.com", private_key: "-----BEGIN PRIVATE KEY-----\nABC\n-----END PRIVATE KEY-----\n" };

test("aceita o JSON colado como está", () => {
  const a = parseServiceAccount(JSON.stringify(key))!;
  assert.equal(a.projectId, "meu-projeto");
  assert.equal(a.clientEmail, key.client_email);
  assert.equal(a.privateKey, key.private_key);
});

test("aceita o JSON em base64 e com espaços em volta", () => {
  const b64 = Buffer.from(JSON.stringify(key)).toString("base64");
  assert.equal(parseServiceAccount(`  ${b64}\n`)!.projectId, "meu-projeto");
  assert.equal(parseServiceAccount(`  ${JSON.stringify(key)}  `)!.projectId, "meu-projeto");
});

test("conserta quebras de linha que viraram \\n literal", () => {
  const mangled = JSON.stringify({ ...key, private_key: "-----BEGIN PRIVATE KEY-----\\nABC\\n-----END PRIVATE KEY-----\\n" });
  assert.equal(parseServiceAccount(mangled)!.privateKey, key.private_key);
});

test("vazio devolve null; lixo e chave incompleta dão erro claro", () => {
  assert.equal(parseServiceAccount(undefined), null);
  assert.equal(parseServiceAccount("  "), null);
  assert.throws(() => parseServiceAccount("{nao-json"), /JSON válido/);
  assert.throws(() => parseServiceAccount(JSON.stringify({ project_id: "x" })), /project_id, client_email e private_key/);
});
