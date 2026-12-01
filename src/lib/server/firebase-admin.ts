import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { parseServiceAccount } from "@/lib/server/service-account";

/** Firestore com permissão de servidor (ignora as regras de segurança), só para rotas de API. */
export function getAdminDb() {
  const account = parseServiceAccount(process.env.FIREBASE_SERVICE_ACCOUNT_KEY);
  const app = getApps()[0] ?? (account ? initializeApp({ credential: cert(account) }) : initializeApp());
  return getFirestore(app);
}
