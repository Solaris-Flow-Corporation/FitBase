/** Limite de pedidos por janela de tempo. Puro: quem guarda a lista de horários é o chamador. */
export function allowHit(times: number[] | undefined, now: number, limit: number, windowMs: number): { allowed: boolean; times: number[] } {
  const recent = (times ?? []).filter((t) => typeof t === "number" && now - t < windowMs);
  if (recent.length >= limit) return { allowed: false, times: recent };
  return { allowed: true, times: [...recent, now] };
}
