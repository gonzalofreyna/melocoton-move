export type MatPricing = {
  base: number;
  single: number;
  msi: number;
  volume: number;
  minimum: number;
  days: number;
  revision: string;
};

export function checkoutUrl() {
  const base = new URL(process.env.NEXT_PUBLIC_PERSONALIZED_MAT_API_URL || "");
  if (base.search || base.hash || base.username || base.password ||
      !(base.protocol === "https:" || (base.protocol === "http:" && base.hostname === "localhost"))) {
    throw new Error("URL de API inválida");
  }
  return base.href.replace(/\/$/, "") + "/checkout";
}

export async function fetchMatPricing(): Promise<MatPricing> {
  const response = await fetch(checkoutUrl(), {
    method: "POST", cache: "no-store", signal: AbortSignal.timeout(10000),
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "pricing" }),
  });
  if (!response.ok) throw new Error("Precios no disponibles");
  const { pricing: p, revision } = await response.json();
  const fields = [p?.base, p?.single, p?.msi, p?.volume, p?.minimum, p?.days];
  if (!fields.every(Number.isSafeInteger) || fields.join("-") !== revision ||
      p.base < 1 || p.minimum < 1 || p.minimum > 99 || p.days < 1 ||
      [p.single, p.msi, p.volume].some(n => n < 0 || n > 99)) {
    throw new Error("Precios inválidos");
  }
  return { ...p, revision };
}
