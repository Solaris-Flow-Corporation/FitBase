import { test } from "node:test";
import assert from "node:assert/strict";
import { formatFrom, getReminderConfig, senderName } from "./reminder-config.ts";

const ok = { RESEND_API_KEY: "re_abc", EMAIL_FROM_ADDRESS: "Avisos@Dominio.com.br", APP_URL: "https://app.exemplo.com/", UNSUBSCRIBE_SECRET: "0123456789abcdef" };

test("config válida é normalizada", () => {
  const c = getReminderConfig(ok);
  assert.equal(c.fromAddress, "avisos@dominio.com.br");
  assert.equal(c.appUrl, "https://app.exemplo.com");
});

test("falta de variável ou valor de exemplo bloqueia o envio", () => {
  assert.throws(() => getReminderConfig({ ...ok, RESEND_API_KEY: "" }), /RESEND_API_KEY/);
  assert.throws(() => getReminderConfig({ ...ok, EMAIL_FROM_ADDRESS: "avisos@SEU-DOMINIO.com.br" }), /EMAIL_FROM_ADDRESS/);
  assert.throws(() => getReminderConfig({ ...ok, APP_URL: "https://SEU-APP.web.app" }), /APP_URL/);
  assert.throws(() => getReminderConfig({ ...ok, APP_URL: "http://app.exemplo.com" }), /https/);
  assert.throws(() => getReminderConfig({ ...ok, UNSUBSCRIBE_SECRET: "curto" }), /16/);
});

test("nome do remetente é seguro", () => {
  assert.equal(senderName('Academia "Força", Ltda <x>'), "Academia Força Ltda x");
  assert.equal(senderName("  "), "FitBase");
  assert.equal(senderName(undefined), "FitBase");
  assert.equal(senderName("Linha\r\nBcc: x@y.com").includes("\n"), false);
  assert.equal(formatFrom("Academia Força", "avisos@d.com"), '"Academia Força" <avisos@d.com>');
});
