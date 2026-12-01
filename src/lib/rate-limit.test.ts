import { test } from "node:test";
import assert from "node:assert/strict";
import { allowHit } from "./rate-limit.ts";

const H = 3600_000;

test("deixa passar até o limite e barra o seguinte", () => {
  let times: number[] | undefined;
  for (let i = 0; i < 3; i++) {
    const r = allowHit(times, 1000 + i, 3, H);
    assert.equal(r.allowed, true);
    times = r.times;
  }
  const blocked = allowHit(times, 2000, 3, H);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.times.length, 3);
});

test("pedidos fora da janela deixam de contar", () => {
  const r = allowHit([0, 10, 20], H + 15, 3, H);
  assert.equal(r.allowed, true);
  assert.deepEqual(r.times, [20, H + 15]);
});

test("lista vazia ou lixo", () => {
  assert.deepEqual(allowHit(undefined, 5, 1, H), { allowed: true, times: [5] });
  assert.equal(allowHit(["x" as any, null as any], 5, 1, H).allowed, true);
});
