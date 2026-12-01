import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { parseServiceAccount } from "@/lib/server/service-account";

function getAdminApp() {
  const account = parseServiceAccount(process.env.FIREBASE_SERVICE_ACCOUNT_KEY);
  return getApps()[0] ?? (account ? initializeApp({ credential: cert(account) }) : initializeApp());
}

/** Firestore com permissão de servidor (ignora as regras de segurança), só para rotas de API. */
export function getAdminDb() {
  return getFirestore(getAdminApp());
}

/** Firebase Authentication com permissão de servidor, só para rotas de API. */
export function getAdminAuth() {
  return getAuth(getAdminApp());
}
