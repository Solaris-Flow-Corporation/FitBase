import { createHmac, timingSafeEqual } from "node:crypto";

/** Ids do Firestore são letras, números, "_" e "-". Qualquer outra coisa (como "/") nunca vira caminho de documento. */
const ID_RE = /^[A-Za-z0-9_-]{1,128}$/;

export function isSafeId(id: string | null | undefined): id is string {
  return !!id && ID_RE.test(id);
}

/** Assinatura do link de descadastro: só quem recebeu o e-mail tem um link válido. */
export function signUnsubscribe(secret: string, uid: string, memberId: string): string {
  return createHmac("sha256", secret).update(`unsubscribe:v1:${uid}:${memberId}`).digest("base64url");
}

export function verifyUnsubscribe(secret: string, uid: string, memberId: string, token: string | null | undefined): boolean {
  if (!secret || !isSafeId(uid) || !isSafeId(memberId) || !token) return false;
  const expected = Buffer.from(signUnsubscribe(secret, uid, memberId));
  const given = Buffer.from(token);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

export function buildUnsubscribeUrl(appUrl: string, secret: string, uid: string, memberId: string): string {
  const q = new URLSearchParams({ u: uid, m: memberId, t: signUnsubscribe(secret, uid, memberId) });
  return `${appUrl}/api/email/unsubscribe?${q.toString()}`;
}
