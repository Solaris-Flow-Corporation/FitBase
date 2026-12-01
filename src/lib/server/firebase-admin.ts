import { getApps, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

/**
 * Firestore com permissão de servidor (ignora as regras de segurança), só para rotas de API.
 * No Firebase App Hosting as credenciais vêm do ambiente; em desenvolvimento use
 * `gcloud auth application-default login`.
 */
export function getAdminDb() {
  const app = getApps()[0] ?? initializeApp();
  return getFirestore(app);
}
