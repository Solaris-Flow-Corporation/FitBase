export type ServiceAccountKey = { projectId: string; clientEmail: string; privateKey: string };

/**
 * Lê a chave de conta de serviço da variável FIREBASE_SERVICE_ACCOUNT_KEY: o JSON baixado do Firebase,
 * colado como está ou convertido em base64. Sem a variável, tenta as credenciais do ambiente (Google Cloud).
 */
export function parseServiceAccount(raw: string | undefined): ServiceAccountKey | null {
  const text = (raw ?? "").trim();
  if (!text) return null;
  let json = text;
  if (!text.startsWith("{")) {
    try {
      json = Buffer.from(text, "base64").toString("utf8");
    } catch {
      throw new Error("FIREBASE_SERVICE_ACCOUNT_KEY não é um JSON nem base64 válido.");
    }
  }
  let key: any;
  try {
    key = JSON.parse(json);
  } catch {
    throw new Error("FIREBASE_SERVICE_ACCOUNT_KEY não é um JSON válido.");
  }
  if (!key?.project_id || !key?.client_email || !key?.private_key) {
    throw new Error("FIREBASE_SERVICE_ACCOUNT_KEY precisa ter project_id, client_email e private_key.");
  }
  return {
    projectId: key.project_id,
    clientEmail: key.client_email,
    // Quando a chave passa por painéis de variáveis, as quebras de linha às vezes viram "\\n" literal.
    privateKey: String(key.private_key).replace(/\\n/g, "\n"),
  };
}

